// Le plan du service, en unités de jeu (1 unité = 10 cm) : x vers le bas à droite de l'écran, y vers le bas à
// gauche, z vers le haut. Aucun dessin ici, seulement des données : les murs et les meubles que Blender rend
// (art/scene.json, écrit par art/export_plan.mjs) et les endroits où les gens vont, que le jeu utilise.
//
//   déchocage │ box 1 à 6                         │ laboratoire
//   ───────── couloir des urgences ──────────────────────────────
//   attente   │ tri │ │ poste de soins │ plâtres │ pause │ │ UHCD
//   couchée   ├─────┘ └─────────────── couloir de l'imagerie ─────
//   hall      │ WC  │ radio │ scanner │ consult. 1 │ 2 │ ascenseur │ linge

export const X0 = 0, Y0 = 0, X1 = 304, Y1 = 182;
export const FL = 1.21;                                    // le sol du bâtiment, 12 cm au-dessus de la rue
/** La hauteur du sol : la rue, le trottoir (abaissé devant les ambulances), le bâtiment. */
export const floorZ = (x, y) => {
  const up = (v, a) => Math.max(0, Math.min(1, (v - a) / 1.2)), west = y > -30 && y < 66 ? up(x, -7) : up(x, -17.2);
  if (x < -60) return 1.2 * Math.min(up(x, -117.2), up(-x, 98.8)); return FL * (x < 1 ? west : Math.min(up(y, -6.2), up(-y, -Y1 - 6.2), up(-x, -X1 - 6.2)));
};
export const BOUNDS = [-122, -62, 372, 262];
export const FRAME = [-12, -8, 312, 186];                  // ce que l'on cadre d'abord : le bâtiment entier
export const FRAME_SM = [-6, 34, 128, 160];                // sur un téléphone : l'accueil, le tri, le poste

const N = -Math.PI / 2, S = Math.PI / 2, E = 0, O = Math.PI; // regarder vers le nord (le fond), le sud (nous), l'est, l'ouest
export const DIR = { N, S, E, O };

/* ---------- Le décor rendu par Blender ---------- */
export const props = [];
const put = (t, ...a) => props.push({ t, a });
const wall = (x0, y0, x1, y1, gaps = [], th = 1.6) => put("wall", x0, y0, x1, y1, gaps, th);
export const BOX_X = [0, 1, 2, 3, 4, 5].map((i) => 56 + 32 * i);

put("site", X0, Y0, X1, Y1);
for (const f of [
  ["corridor", 0, 0, X1, Y1], ["crit", 0, 0, 56, 50], ...BOX_X.map((x) => ["box", x, 0, 32, 50]), ["lab", 248, 0, 56, 50],
  ["lie", 0, 72, 52, 28], ["tri", 52, 72, 32, 32], ["hall", 0, 100, 52, 82], ["hall", 52, 104, 32, 78], ["wc", 58, 160, 26, 22],
  ["poste", 100, 72, 64, 40], ["platre", 164, 72, 32, 40], ["pause", 196, 72, 32, 40], ["uhcd", 244, 72, 60, 40],
  ["radio", 84, 132, 38, 50], ["scan", 122, 132, 52, 50], ["cc", 174, 132, 32, 50], ["cc", 206, 132, 32, 50], ["lift", 238, 132, 32, 50], ["linge", 270, 132, 34, 50],
]) put("floor", ...f);

wall(0, 0, 0, Y1, [[61, 17], [128, 17]], 2.6); wall(0, 0, X1, 0, [], 2.6); wall(X1, 0, X1, Y1, [], 2.6); wall(0, Y1, X1, Y1, [], 2.6);
wall(0, 50, X1, 50, [[28, 18], ...BOX_X.map((x) => [x + 21, 14]), [276, 12]]);
for (const x of [...BOX_X, 248]) wall(x, 0, x, 50);
wall(52, 72, 84, 72); wall(164, 72, 228, 72, [[212, 12]]); wall(244, 72, X1, 72);
wall(0, 100, 52, 100); wall(52, 72, 52, 104); wall(52, 104, 84, 104, [[76, 11]]); wall(84, 72, 84, 104, [[88, 12]]); wall(84, 104, 84, Y1, [[122, 17]]);
wall(58, 160, 84, 160, [[66, 10]]); wall(58, 160, 58, Y1);
wall(164, 72, 164, 112); wall(196, 72, 196, 112); wall(228, 72, 228, 112); wall(164, 112, 228, 112, [[180, 14]]); wall(244, 72, 244, 112); wall(244, 112, X1, 112, [[274, 15]]);
wall(84, 132, X1, 132, [[103, 14], [152, 14], [184, 12], [216, 12], [254, 15], [286, 12]]);
for (const x of [122, 174, 206, 238, 270]) wall(x, 132, x, Y1);

// Le hall : la banque d'accueil, les bancs, le distributeur, le coin des enfants.
put("counter", 8, 109, 38, 5); put("screen", 22, 111, 1.05, "N"); put("screen", 40, 111, 1.05, "N");
put("callboard", 50, 105);
for (const c of [142, 156, 170]) for (const x of [7, 32]) put("bench", x, c);
put("vending", 56, 105.5); put("fountain", 68.5, 106); put("kids", 71, 148); put("wccabin", 71, 166); put("sink", 60, 178.6); put("rack", 47.5, 131);
// L'attente couchée : les brancards (vivants) s'y rangent ; au mur, les fluides.
for (const x of [8, 20, 32, 44]) put("bayslot", x, 86);
// Le tri.
put("desk", 55, 75, 14, 6); put("screen", 62, 77.5, .75, "S"); put("chair", 75.5, 84, "S"); put("cabinet", 71, 73.2, 11, 4); put("scale", 56, 99);
// Le déchocage et les box : le brancard est vivant, le reste est fixé.
for (const x of [14, 40]) { put("headwall", x, 1.6, true); put("monitor", x - 6.5, 4.5); put("lamp", x + 1, 6); }
put("crash", 50, 38, 5, 8); put("shelf", 2, 36, 3.6, 11);
BOX_X.forEach((x) => { put("headwall", x + 9.5, 1.6, false); put("monitor", x + 3.6, 5); put("cabinet", x + 19.5, 1.6, 11, 4.4); put("chair", x + 26.5, 13, "S"); put("rail", x + 17, 3, 32); });
// Le laboratoire : les automates, les paillasses.
put("bench2", 252, 2, 46, 6); put("analyser", 256, 3); put("analyser", 270, 3); put("fridge", 290, 2); put("desk", 262, 24, 22, 6); put("micro", 268, 27); put("screen", 279, 26.5, .75, "S");
// Le poste de soins : un comptoir sur chaque couloir, les écrans au milieu.
put("counter", 104, 72, 40, 5); put("counter", 104, 107, 36, 5); put("counter", 100, 79, 5, 26);
put("desk", 108, 90, 32, 6); for (const x of [113, 124, 135]) put("screen", x, 92.5, .75, "N");
for (const x of [112, 122, 132]) put("screen", x + 3, 109.4, 1.05, "N");
put("pharma", 158, 78, 4.4, 26); put("board", 116, 79);
// La salle des plâtres, la salle de pause.
put("couch", 171, 88, 20, 7); put("cabinet", 166.5, 73.4, 14, 4.4); put("shelf", 182, 73.4, 12, 3.6);
put("cabinet", 198, 74, 12, 4.4, "coffee"); put("roundtable", 212, 97, 5.4); put("sofa", 221, 84); put("fridge", 219, 73.5);
// L'UHCD : trois lits.
for (const i of [0, 1, 2]) { put("bed", 247 + 19 * i, 77); put("monitor", 258.5 + 19 * i, 77); }
// La radio, le scanner.
put("xray", 104.6, 148); put("shield", 110, 143); put("desk", 111, 134.2, 9, 5); put("screen", 115.5, 136.5, .75, "S"); put("viewbox", 88, 133.6);
put("ct", 127, 151); put("shield", 160, 146, 13); put("desk", 161, 134.4, 11, 5); put("screen", 164, 136.5, .75, "S"); put("screen", 169, 136.5, .75, "S"); put("cabinet", 124, 134.2, 4.4, 10);
// Les consultations.
for (const x of [174, 206]) { put("couch", x + 11, 162, 19, 7); put("desk", x + 15, 143, 14, 6); put("screen", x + 24, 145, .75, "N"); put("cabinet", x + 2, 174, 4.4, 7); put("poster", x + 15, 133); }
// L'ascenseur monte-malades ; le local du linge.
put("lift", 238, 132, 32, 50); put("shelf", 272, 176, 30, 4); put("shelf", 299, 142, 4, 28); put("linen", 279, 160); put("linen", 290, 160);
// Dehors.
put("bay", -20, 18); put("bay", -47, 18); put("totem", -7, 98); put("benchOut", -9, 158); put("zebra", -110, 120, 46, 16);

/* ---------- Ce qui est vivant dans le décor : plantes, portes ----------
   Les arbres ne servent plus qu'à l'export Blender (scene.json) : à l'écran, ce sont ceux de la ville. */
export const trees = [];
{
  const T = (m, x, y, s = 1) => trees.push({ m, x, y, s });
  for (let i = 0, x = 12; x < X1 + 60; x += 34, i++) T(["treeRound", "treeTall", "treeCherry"][i % 3], x, -26 - (i % 2) * 7, .95 + .1 * (i % 3));
  for (let i = 0, x = 20; x < X1 + 60; x += 38, i++) T(["treeCherry", "treeRound", "treeTall"][i % 3], x, Y1 + 30 + (i % 2) * 9, 1 + .08 * (i % 3));
  for (let i = 0, y = 12; y < Y1 + 10; y += 36, i++) T(["treeTall", "treeCherry", "treeRound"][i % 3], X1 + 28 + (i % 2) * 8, y, 1.02);
  T("treeCherry", -13.4, 178, .9); T("treeTall", -13.4, 214, .9); T("treeRound", -13.2, -52, .85);
  for (let i = 0, x = 6; x < X1; x += 21, i++) if (i % 4 !== 3) T("bush", x, Y1 + 9, 1 + .15 * (i % 2));
  for (let i = 0, y = 8; y < Y1; y += 23, i++) if (i % 3 !== 2) T("bush", X1 + 9, y, 1.05);
  for (let i = 0, x = 8; x < X1; x += 25, i++) if (i % 3 !== 1) T("bush", x, -8, .95);
  T("bush", -9, 146, .9); T("bush", -9, 172, 1);
}
props.push({ t: "shade", a: trees.map((q) => [q.m, q.x, q.y, q.s]) });               // leur ombre, elle, est dans l'image
export const plants = [[4.5, 176], [80, 109], [80, 155], [96, 126.5], [168, 63.5 + 5], [240, 68.5], [200, 108.5], [265.5, 128.8], [301, 128]].map(([x, y]) => ({ x, y }));
// Une porte coulissante : le long de x ou de y, son centre, sa largeur ; elle s'ouvre quand quelqu'un approche.
export const doors = [
  { ax: "y", x: 0, y: 61, w: 17, glass: 1 }, { ax: "y", x: 0, y: 128, w: 17, glass: 1 },
  { ax: "x", x: 28, y: 50, w: 18, glass: 1 }, ...BOX_X.map((x) => ({ ax: "x", x: x + 21, y: 50, w: 14, glass: 1 })), { ax: "x", x: 276, y: 50, w: 12 },
  { ax: "x", x: 76, y: 104, w: 11 }, { ax: "y", x: 84, y: 88, w: 12 }, { ax: "x", x: 180, y: 112, w: 14 }, { ax: "x", x: 212, y: 72, w: 12 }, { ax: "x", x: 274, y: 112, w: 15, glass: 1 },
  { ax: "x", x: 103, y: 132, w: 14 }, { ax: "x", x: 152, y: 132, w: 14 }, { ax: "x", x: 184, y: 132, w: 12 }, { ax: "x", x: 216, y: 132, w: 12 }, { ax: "x", x: 286, y: 132, w: 12 }, { ax: "x", x: 66, y: 160, w: 10 },
  { ax: "x", x: 254, y: 132, w: 15, lift: 1 },
].map((d) => ({ ...d, o: 0 }));

export const labels = [
  [28, 0, "Déchocage", "#F0605F"], ...BOX_X.map((x, i) => [x + 16, 0, "Box " + (i + 1), "#2FA9A0"]), [276, 0, "Laboratoire", "#8A6FD1"],
  [26, 73, "Attente couchée", "#E58A2E"], [68, 72, "Tri", "#E58A2E"], [27, 101, "Accueil", "#2C8FCB"], [132, 72, "Poste de soins", "#2C8FCB"], [180, 72, "Plâtres", "#D9772B"], [212, 72, "Salle de pause", "#7C9A3C"], [274, 72, "UHCD", "#5B7FD6"],
  [103, 132, "Radio", "#8A6FD1"], [148, 132, "Scanner", "#8A6FD1"], [190, 132, "Consultation 1", "#3A9E6E"], [222, 132, "Consultation 2", "#3A9E6E"], [254, 132, "Vers les étages", "#5D6E82"], [287, 132, "Linge", "#5D6E82"],
];

/* ---------- Les couloirs : un petit graphe ---------- */
export const nodes = {}, edges = [];
const node = (id, x, y) => { nodes[id] = [x, y]; return id; };
const chain = (...ids) => { for (let i = 1; i < ids.length; i++) edges.push([ids[i - 1], ids[i]]); };
{
  const A = [["aW", 6], ["a28", 28], ["a48", 48], ["a77", 77], ["a92", 92], ["a109", 109], ["a141", 141], ["a152", 152], ["a173", 173], ["a205", 205], ["a212", 212], ["a236", 236], ["a276", 276]];
  const B = [["b84", 84], ["b92", 92], ["b103", 103], ["b152", 152], ["b180", 180], ["b184", 184], ["b216", 216], ["b236", 236], ["b254", 254], ["b274", 274], ["b286", 286]];
  for (const [id, x] of A) node(id, x, 61);
  for (const [id, x] of B) node(id, x, 122);
  chain(...A.map((q) => q[0])); chain(...B.map((q) => q[0]));
  node("w88", 92, 88); chain("a92", "w88", "b92");
  node("p90", 152, 92); chain("a152", "p90", "b152");
  chain("a236", "b236");
  node("h70", 70, 122); node("h55", 55, 128); node("h29", 29.5, 130); node("h8", 8, 129); chain("b84", "h70", "h55", "h29", "h8");
  node("out", -10, 128); chain("h8", "out"); node("outS", -5.5, 200); node("outF", -5.5, 262); chain("out", "outS", "outF"); node("outN", -8, 61); chain("out", "outN", "aW");
  node("ruN", -5, -62); chain("outN", "ruN");
}
export const wide = new Set(Object.keys(nodes).filter((id) => /^[ab]\d|^aW|^out|^ru/.test(id)));   // là où chacun tient son côté
// Le plus court chemin d'un nœud à l'autre (Floyd–Warshall).
export const next = {};
{
  const ids = Object.keys(nodes), n = ids.length, D = ids.map(() => Array(n).fill(Infinity)), P = ids.map(() => Array(n).fill(-1));
  ids.forEach((_, i) => { D[i][i] = 0; P[i][i] = i; });
  for (const [a, b] of edges) { const i = ids.indexOf(a), j = ids.indexOf(b), d = Math.hypot(nodes[a][0] - nodes[b][0], nodes[a][1] - nodes[b][1]); D[i][j] = D[j][i] = d; P[i][j] = j; P[j][i] = i; }
  for (let m = 0; m < n; m++) for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) if (D[i][m] + D[m][j] < D[i][j]) { D[i][j] = D[i][m] + D[m][j]; P[i][j] = P[i][m]; }
  ids.forEach((a, i) => { next[a] = {}; ids.forEach((b, j) => { if (P[i][j] >= 0) next[a][b] = ids[P[i][j]]; }); });
}

/* ---------- Les lieux ----------
   Un lieu : le nœud du couloir où l'on s'accroche (n), le chemin de là à l'endroit exact (in), et vers où l'on y
   regarde (h). Pour un brancard, h va de la tête aux pieds : on sait ainsi s'il entre en avant ou en marche arrière. */
export const at = (n, h, ...pts) => ({ n, h, in: pts });
export const end = (loc) => (loc.in.length ? loc.in[loc.in.length - 1] : nodes[loc.n]);

// Les places de soin.
export const places = [];
const place = (kind, name, n, door, bed, extra) => {
  const [bx, by] = bed, [dx, dy] = door, s = dy < by ? 1 : -1;    // s : la pièce est au nord (-1) ou au sud (+1) de son couloir
  places.push({
    kind, name, bed, h: S,
    cart: at(n, S, [dx, dy - 6], [bx, 36], [bx, by]),                       // le brancard de la place
    side: at(n, S, [dx, dy - 6], [bx + 11, 36], [bx + 11, by]),             // celui d'à côté, le temps d'un transfert
    pat: at(n, O, [dx, dy - 6], [bx + 6.6, 33], [bx + 6.6, by + 5]),        // le patient, au bord du lit
    doc: at(n, O, [dx, dy - 6], [bx + 6.6, 33], [bx + 6.4, by - 3]),
    ide: at(n, E, [dx, dy - 6], [bx, 36], [bx - 5.6, 35], [bx - 5.8, by - 2]),
    foot: at(n, N, [dx, dy - 6], [bx + 1, 37]),
    third: at(n, N + .5, [dx, dy - 6], [bx + 10, 34]),
    comp: at(n, S, [dx, dy - 6], [bx + 17, 24], [bx + 17, 13]),
    ...extra, who: null, dirty: false, cartOf: null,
  });
};
place("sauv", "Déchocage 1", "a28", [28, 50], [14, 21], { comp: null });
place("sauv", "Déchocage 2", "a28", [28, 50], [40, 21], { comp: null });
BOX_X.forEach((x, i) => place("box", "Box " + (i + 1), x === 216 ? "a236" : "a" + (x + 21), [x + 21, 50], [x + 9.5, 21]));
[174, 206].forEach((x, i) => {
  const n = "b" + (x + 10), d = [x + 10, 139];
  places.push({ kind: "cc", name: "Consultation " + (i + 1), h: S, sit: [x + 17, 167.6], pat: at(n, S, d, [x + 8, 152], [x + 8, 173.5], [x + 17, 173.5]), doc: at(n, E, d, [x + 8, 152], [x + 9, 167.5]), desk: at(n, S, d, [x + 11, 141], [x + 22, 139.8]), ide: at(n, N, d, [x + 8, 152], [x + 8, 173.5], [x + 24, 175.5]), comp: at(n, E, d, [x + 7, 152], [x + 5.5, 158]), who: null, dirty: false });
});
[0, 1, 2].forEach((i) => {
  const bx = 251.5 + 19 * i, n = "b274", d = [274, 106];
  places.push({ kind: "uhcd", name: "UHCD " + (i + 1), h: S, bed: [bx, 86.5], z: 5.3, side: at(n, S, d, [bx + 9, 103], [bx + 9, 88]), pat: at(n, O, d, [bx + 7, 102], [bx + 7, 90]), doc: at(n, O, d, [bx + 7, 102], [bx + 6.6, 84]), ide: at(n, O, d, [bx + 7, 102], [bx + 6.6, 84]), foot: at(n, N, d, [bx, 101]), who: null, dirty: false });
});
// La salle des plâtres : on s'assoit au bord du divan, jambe tendue.
export const platre = { name: "Salle des plâtres", sit: [181, 93.6], h: S, pat: at("b180", S, [180, 106], [181, 100.5]), carer: at("b180", -.5, [180, 106], [172.8, 101.5]), chair: at("b180", S, [180, 105], [187.5, 101]), who: null };

// Le hall.
export const seats = [];
for (const [r, c] of [142, 156, 170].entries()) for (const [col, x0] of [7, 32].entries()) for (let i = 0; i < 3; i++) {
  const sx = x0 + 3.3 + i * 6.2;
  seats.push({ id: `${r}${col}${i}`, row: r * 2 + col, i, pos: [sx, c], who: null, loc: at(col ? "h55" : "h29", S, [col ? 55 : 29.5, c + 6], [sx, c + 6]) });
}
export const stands = [[61, 131], [66, 137], [61, 143], [77, 133], [79, 140], [62, 151]].map(([x, y]) => ({ stand: true, who: null, pos: [x, y], loc: at("h70", O, [66, 128], [x, y]) }));
export const queue = [[18, 119], [23, 122.5], [29, 124.5], [35, 125.5], [41, 126.5], [47, 128]];
export const spots = {
  desk: [at("h29", N, [18, 119]), at("h29", N, [36, 119])],                                        // devant chaque guichet
  adm: [{ x: 18, y: 105.2, h: S }, { x: 36, y: 105.2, h: S }],                                       // derrière
  iaoDesk: at("b84", N, [82, 88], [74, 90], [66.5, 90], [62, 84.2]), iaoCare: at("w88", E, [82, 88], [72, 91], [69, 85.5]),
  iaoCall: at("h70", O, [72, 113], [64, 122]), triChair: at("h70", S, [76, 110], [76, 97], [75.5, 90.5]), triPos: [75.5, 84.4],
  triComp: at("h70", N, [76, 110], [76, 98], [81, 95]),
  call: at("b84", O, [66, 125]), call2: at("b84", O, [64, 119]),
  vending: at("h70", N, [60, 113.5]), fountain: at("h70", N, [70, 111.5]), wc: at("h70", S, [66, 154], [66, 163.6], [76.5, 163.6]), sink: at("h70", S, [66, 154], [62, 164], [62, 175.4]),
  kids: at("h70", S, [66, 134], [71, 142.6]), phoneOut: at("out", O, [-8, 138]), smoke: at("out", O, [-9, 151]),
  guard: at("h8", E, [5, 137.5]), guard2: at("h70", O, [79, 116]),
};
spots.iaoDesk.n = "w88"; spots.iaoDesk.in = [[82, 88], [74, 91], [64, 91], [62, 84.4]];
spots.iaoTour = seats.filter((s) => s.i === 1).map((s) => at("h55", N, [55, s.pos[1] + 7], [s.pos[0], s.pos[1] + 7]));

// Le poste : les écrans face à nous, le comptoir ; la pause ; les brancardiers près de leur couloir.
spots.poste = [113, 124, 135].map((x) => at("p90", S, [147, 86], [x, 86.6])).concat([112, 122, 132].map((x) => at("p90", S, [147, 101], [x, 103.4])));
spots.pharma = at("p90", E, [154.6, 96]); spots.board = at("p90", N, [146, 83], [116, 82.4]);
spots.lean = [[95.5, 82], [95.5, 90], [95.5, 98]].map((q) => at("w88", E, q));
spots.pause = [[212, 88.8, S], [204.5, 97, E], [219.5, 97, O]].map(([x, y, h]) => at("a212", h, [212, 80], [x < 212 ? 203 : 215, 87], [x, y])); spots.pause[0].in = [[212, 80], [212, 88.8]];
spots.coffee = at("a212", N, [212, 80], [204, 81.6]); spots.sofa = { loc: at("a212", S, [212, 80], [217.4, 90]), pos: [217.4, 84.4] };
spots.linen = at("b286", S, [286, 140], [282, 153.5]); spots.lab = at("a276", S, [276, 42], [257, 33], [257, 17], [272, 19.5]); spots.labBench = at("a276", N, [276, 42], [257, 33], [257, 12.5]);
spots.labIn = at("a276", N, [276, 41], [272, 33.5]);
spots.radioOp = at("b103", S, [103, 139], [109, 141.5]); spots.radioIn = spots.radioOp; spots.radioDesk = at("b103", N, [103, 139], [109, 142], [115.5, 141]);
spots.scanDesk = at("b152", N, [152, 139], [158, 142], [166, 141.6]);
spots.mop = [at("a48", S, [40, 66]), at("a141", S, [130, 66]), at("a205", S, [196, 66]), at("b152", N, [130, 118]), at("b216", N, [205, 118]), at("h55", S, [56, 136]), at("b236", N, [236, 100])];
spots.brWait = [at("a92", S, [88, 68]), at("w88", O, [88.5, 97])];

// Les brancards : les places de l'attente couchée, face au couloir ; les fauteuils, à l'entrée du hall.
export const slots = [8, 20, 32, 44].map((x, i) => ({ id: i, who: null, cart: null, bed: [x, 86], h: S, loc: at(i < 2 ? "a28" : "a48", S, [x, 70], [x, 86]), side: at(i < 2 ? "a28" : "a48", N, [x + (i < 3 ? 6 : -6), 68]), ide: at(i < 2 ? "a28" : "a48", i < 3 ? O : E, [x + (i < 3 ? 6 : -6), 70], [x + (i < 3 ? 5.8 : -5.8), 83]) }));
export const chairs = [[73, 118], [80, 118]].map(([x, y]) => ({ loc: at("h70", N, [x, y]), cart: null }));
chairs[0].loc = at("b84", S, [88, 109]); chairs[1].loc = at("w88", S, [96, 108]);
export const imaging = {
  radio: { n: "b103", name: "la radio", side: at("b103", S, [103, 138], [96, 146], [96, 158]), foot: at("b103", E, [103, 138], [99, 148], [99.4, 163]), table: [107.6, 160], h: S, z: 7.9, op: spots.radioDesk, wait: at("b103", E, [97, 126.5]), busy: null },
  scan: { n: "b152", name: "le scanner", side: at("b152", E, [152, 139], [150, 149]), foot: at("b152", S, [152, 139], [156, 155]), table: [151, 162], in: [141, 162], h: E, z: 8, op: spots.scanDesk, wait: at("b152", E, [145, 126.5]), busy: null },
};
export const lift = { loc: at("b254", S, [254, 138], [254, 156]), busy: null };
export const exit = at("outF", S), street = at("outF", N), staffDoor = at("ruN", N);

/** Ce que la ville du jeu (jeu/ville.js) doit savoir de ce bâtiment : son emprise, la porte des ambulances, celle des patients. */
export const terrain = { seed: 5, taille: "petit", rects: [[X0, Y0, X1, Y1]], nodes: { amb: [-8, 77], out: [-10, 128], outF: [-5.5, 162] }, trees: [] };
/** La rue devant l'hôpital, telle que cette ville la trace : on roule à droite. */
export const rue = { monte: -126, descend: -154, y0: -300, y1: 520, trottoir: -105 };
// Les ambulances remontent la rue, entrent dans la cour, reculent jusqu'à leur porte : le brancard en sort et file dans le couloir.
export const amb = {
  start: [rue.monte, 380],
  hold: [[rue.monte, 60], [rue.monte, 130]].map(([x, y]) => ({ x, y, by: null })),
  bays: [-20, -47].map((x) => ({ x, y: 18, by: null, app: [[rue.monte, 0], [rue.monte, -40], [x, -40], [x, -62]], recule: [x, 18], out: [[x, -44], [x, -68], [rue.monte, -68], [rue.monte, rue.y0]], rear: at("outN", N, [x, 61]), inside: [x, 38], out0: [x, 58], clean: at("outN", O, [x + 10, 58]) })),
  hand: at("aW", E, [18, 61]),
};
