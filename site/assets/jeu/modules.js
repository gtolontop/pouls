// Les salles de l'hôpital, une par une. Chaque salle est un module : le même toujours, posé où l'on veut (hopital.js).
// Blender en modélise le décor (art/kit.py, à partir de art/kit.json) ; le jeu y lit où chacun se tient.
//
// Repère d'une salle, en unités de 10 cm : x vers la droite, y vers nous. Le mur du fond est en y = 0, le mur des portes en
// y = 46, et le bout de couloir devant va de y = 46 à y = 72. La largeur est un multiple de 20.
export const D = 46, CORR = 26, PITCH = D + CORR, AXIS = D + CORR / 2;
const N = -Math.PI / 2, S = Math.PI / 2, E = 0, O = Math.PI;
export const MODULES = {};
// Un poste pour un figurant : le lieu, la pose, le métier. La salle vit aussi sans lui. pos : là où il est assis, s'il l'est.
const vie = (l, pose, qui) => ({ ...l, pose, qui });

const mod = (id, o) => {
  const m = { id, w: 40, dw: 15, props: [], places: [], spots: {}, doors: [], ...o }; m.door ??= m.w / 2; MODULES[id] = m;
  // Un lieu : par quelle porte on y entre (nx, sur l'axe du couloir), les points du chemin, le cap une fois arrivé.
  const from = (nx, h, ...pts) => ({ h, nx, in: [[nx, 42], ...pts] }), L = (h, ...pts) => from(m.door, h, ...pts), roll = (h, nx, ...pts) => ({ h, nx, roll: true, in: pts });
  const put = (t, ...a) => m.props.push({ t, a });
  // Une place couchée, la tête au fond, derrière sa propre porte vitrée. Le brancard y va tout droit, la tête la première, poussé
  // côté pieds ; celui qui amène quelqu'un se range à côté (side), à gap du premier.
  const bay = (kind, bx, by, x = {}) => {
    const g = x.gap || 8.6, c = x.e || (x.z === 5.3 ? 6.5 : 5.8), e = x.e || 6.4, d = x.e || 6.2, dx = bx + (x.dc ?? 4.3), l = (h, ...p) => from(dx, h, ...p); m.doors.push({ x: dx, w: x.dw || 17.4 });
    m.places.push({ kind, bed: [bx, by], z: 6.6, h: S, cart: roll(S, bx, [bx, by]), side: roll(S, bx + g, [bx + g, x.sy || by]), pat: l(O, [bx + e, 35], [bx + e, by + 5]), doc: l(O, [bx + d, 35], [bx + d, by + 3.6]), ide: l(E, [bx - c, 35], [bx - c, by - 2]), foot: l(N, [bx + .5, 35.5]), ...x });
  };
  const bed = (kind, bx, x = {}) => { bay(kind, bx, 13.6, { z: 5.3, fixed: true, gap: 8.5, sy: 21.5, dc: 5.1, dw: 14, ...x }); put("bed", bx - 4.5, 4); };
  o.build({ L, from, roll, put, bay, bed, m }); delete m.build; if (!m.doors.length && !m.open) m.doors.push({ x: m.door, w: m.dw }); return m;
};

/* ---------- Le sas des ambulances : on y arrive, et on y attend une place à l'abri, chacun sur son emplacement, sous ses prises ---------- */
mod("sas", { w: 80, name: "Ambulances", col: "#F0605F", floor: "crit", open: true, build({ from, roll, put, m }) {
  const l = [10, 25, 40, 55, 70]; m.spots.bays = [2, 1, 3, 0, 4].map((i) => roll(S, l[i], [l[i], 16.5])); for (const x of l) { put("bayslot", x, 17.5); put("headwall", x, 1.6, false); }
  m.spots.vie = [vie(from(77, O, [77, 42], [77, 36]), "write", "ide")];
} });

/* ---------- Le hall : on entre à gauche, on s'enregistre, on s'assoit face à l'écran d'appel ; à droite, le passage vers les soins ----------
   Le comptoir a sa file, l'attente son allée, et ce dont on se sert est contre un mur, avec la place de s'y tenir. */
mod("hall", { w: 120, name: "Accueil", col: "#2C8FCB", floor: "hall", open: true, door: 110, build({ from, put, m }) {
  put("counter", 5, 13.4, 26, 5); put("screen", 13, 15.4, 1.05, "N"); put("screen", 24.6, 15.4, 1.05, "N"); put("enseigne", 18, 19, "ACCUEIL"); put("shelf", 7, 1.2, 20, 3.4);
  put("potelets", [[14, 30], [14, 36.5], [14, 43]]); put("potelets", [[24, 30], [24, 36.5], [24, 43]]); put("attente", 19, 28.4); put("borne", 5, 28); put("presentoir", 4.6, 39);
  m.seats = []; for (const [r, c] of [5.6, 20.7, 35.8].entries()) for (const [k, x0] of [37, 64].entries()) { const n = r < 2 && k ? 2 : 3; put("bench", x0, c, n); for (let i = 0; i < n; i++) { const sx = x0 + 3.3 + i * 6.2; m.seats.push({ row: r * 2 + k, i, pos: [sx, c], loc: { h: S, nx: 60, in: [[60, 50], [60, c + 6.3], [sx, c + 6.3]] } }); } }
  m.seats.sort((a, b) => [0, 2, 1][a.i] - [0, 2, 1][b.i]);   // on s'installe d'abord loin les uns des autres
  put("parc", 80.6, 20.8); put("appel", 98.6, 43); put("horloge", 57.6, .9); put("poster", 44, .9); put("poster", 71, .9);
  put("vending", 83.8, 1.2); put("fountain", 94.4, 1.2); put("coinEnfants", 92, 28.4); put("poubelle", 101.2, 2.8);
  m.stands = [37, 43.6, 50.2, 66.8, 73.4, 80, 86.6, 93.2].map((x) => ({ pos: [x, 46.8], stand: true, loc: { h: S, nx: x, in: [[x, 46.8]] } }));
  m.plants = [[3.6, 21.6], [32.6, 39], [32.6, 5]];
  const file = (x) => from(19, N, [19, 44], [19, 29], [x, 25], [x, 22.6]);
  m.spots = { desk: file(13), desk2: file(24.6), adm: [[13, 9.4], [24.6, 9.4]], fauteuil: { ...from(60, S, [60, 50], [60, 26.6], [80.6, 26.6], [80.6, 20.8]) }, vie: [vie(from(19, N, [19, 44], [19, 38]), "idle", "visiteur"), vie(from(105, N, [105, 48], [105, 13], [88.4, 11]), "buy", "visiteur"), vie(from(5, N, [9, 47], [9, 36], [5, 33.4]), "type", "visiteur"), vie(from(31, O, [31, 48], [30.4, 27]), "listen", "agent")] };
} });

/* ---------- Les urgences ---------- */
// Deux postes de tri complets, en miroir, séparés par un paravent : le bureau de l'infirmière, le fauteuil, la tension, la balance et sa toise.
mod("tri", { w: 60, dw: 18, name: "Tri", col: "#E58A2E", floor: "tri", build({ L, put, m }) {
  put("paravent", 30, 11, 25); m.spots.vie = [];
  for (const [i, s] of [-1, 1].entries()) {
    const X = (u) => 30 + s * u, coin = (u, w) => (s > 0 ? X(u) : X(u) - w), c = X(20.5), deb = X(13.6);
    put("desk", coin(2.4, 13), 1.8, 13, 6); put("screen", X(9.4), 4.1, .75, "S"); put("tabouret", X(9.4), 11.4, "sky"); put("cabinet", coin(18.8, 9.6), 1.4, 9.6, 4);
    put("fauteuilExam", c, 21); put("tension", X(27), 18.4); put("scale", i ? 33 : 1.2, 30.6); put("poubelle", X(17.1), 3, "sun"); put("poster", coin(20.6, 5), .9);
    m.places.push({ kind: "tri", sit: [c, 21], z: 4.5, h: S, pat: L(S, [30 + 7 * i, 38], [c - s * 1.4, 34], [c, 27.4]), ide: L(s < 0 ? O - .4 : E, i ? [40, 36] : [30, 36], [deb, 24], [deb, i ? 21.6 : 18.4]) });
    m.spots.vie.push(vie(L(N, i ? [40, 36] : [30, 36], [X(7.4) + 2 * i, 24], [X(9.4), 13.6]), "type", "ide"));
  }
  m.spots.parent = []; m.plants = [[56, 41.6]];
} });
// Trois box alignés, au même pas. Dans chacun, de gauche à droite : ce qui sert à la famille et à l'hygiène contre le rideau, huit unités
// libres, le lit sous ses prises, et la place d'un second brancard. La tête du lit reste dégagée côté caméra.
const urg = (id, name, n0) => mod(id, { w: 100, name, col: "#2FA9A0", floor: "box", build({ from, put, bay, m }) {
  m.spots.vie = []; m.spots.parent = []; put("rideaux", 100, [33.2, 66.4], 32);
  for (const [i, bx] of [19.6, 52.8, 86].entries()) {
    const g = bx - 19.6; put("headwall", bx, 1.6, false); put("scope", bx - 9.6, 3); put("cabinet", g + 1.4, 1.4, 6, 4); put("chariot", bx + 7.7, 1.4); put("poubelle", g + 2.8, 15.4); put("poubelle", g + 2.8, 18.8, "sun"); put("chair@E", g + 4.4, 24.6); put("tabouret", g + 3, 29.4, "teal"); put("parc", bx - 9.8, 34);
    bay("box", bx, 19.5, { name: "Box " + (n0 + i), mon: [bx - 9.6, 3], perf: [bx - 4.4, 10], gap: 8, dc: 3.9, dw: 16.6, e: 6.8 });
    m.spots.parent.push({ ...from(bx + 3.9, E, [bx - 6, 35], [g + 9.8, 27], [g + 9.8, 24.6]), pos: [g + 4.4, 24.6], z: 4.5 }); if (i !== 1) m.spots.vie.push(vie(from(bx + 3.9, N, [bx - 7, 35], [g + 9.6, 27], [g + 9.4, 14], [g + 4, 9.4]), "wash", i ? "doc" : "ide"));
  }
} });
urg("urgA", "Urgences A", 1); urg("urgB", "Urgences B", 4); urg("urgC", "Urgences C", 7); urg("urgD", "Urgences D", 10);
// Le déchocage : de la place tout autour du lit, et l'essentiel à portée de main, contre le mur du fond.
mod("dechoc", { w: 80, dw: 18, name: "Déchocage", col: "#F0605F", floor: "crit", build({ from, put, bay, m }) {
  m.spots.parent = []; for (const [i, bx] of [22, 62].entries()) {
    put("headwall", bx, 1.6, true); put("scope", bx - 9.6, 3); put("lamp", bx + 9.6, 3); put("ventil", bx - 13.4, 7.4); put("chair@E", bx - 17.4, 26); put("marque", bx - 12.6, 8.6, bx + 13.6, 32, "#F4796B"); bay("sauv", bx, 19.5, { gap: 8.4, dc: 4.6, dw: 19, e: 6.8, name: "Déchocage " + (i + 1), mon: [bx - 9.6, 3], perf: [bx - 4.4, 10] });
    m.spots.parent.push({ ...from(bx + 4.6, E, [bx - 7, 36], [bx - 12, 33], [bx - 12, 26]), pos: [bx - 17.4, 26], z: 4.5 });
  }
  put("cabinet", 1.2, 1.4, 5.6, 4); put("crash", 34.1, 1.6, 5, 7.4); put("poubelle", 76.6, 3); put("poubelle", 76.6, 6.6, "sun"); put("chariot", 69.6, 1.4);
  m.spots.vie = [vie(from(66.6, O, [54, 36], [51, 32], [51, 15], [42.6, 12], [42.6, 5.4]), "care", "ide"), vie(from(26.6, N, [14, 36], [10.6, 32], [10.6, 14], [4.4, 13], [4.4, 9.4]), "gel", "doc")];
} });

/* ---------- Le plateau technique ---------- */
// La radio : le manipulateur se tient derrière son paravent plombé, tourné vers la table. Le mur du fond a le potter debout et les clichés.
mod("radio", { name: "Radio", col: "#8A6FD1", floor: "radio", door: 14.8, build({ L, roll, put, m }) {
  put("xray", 24, 8); put("desk", 1.6, 1.4, 9.6, 5); put("screen", 6, 3.6, .75, "S"); put("ecranPlombe", 11, 15, 30); put("bucky", 14, 1.2); put("tabliers", 32.6, 2.6); put("chariot@N", 38, 43.6); put("poubelle", 30.8, 43.4); put("marque", 12.4, 8.6, 21, 31, "#FFCB47");
  m.places.push({ kind: "radio", bed: [27, 20], z: 7.9, h: S, side: roll(S, 16.6, [16.6, 20]), foot: L(N, [20, 37], [26, 36.5]), pat: L(E, [18, 37], [20, 27]), op: L(E, [10, 38], [5.6, 34], [5.6, 22]) });
  m.spots.vie = [vie(L(N, [10, 38], [5.6, 34], [5.6, 10]), "type", "manip")];
} });
// Le scanner et l'IRM : la machine à gauche, dégagée des deux côtés ; à droite, derrière la vitre, la salle de commande, sa propre porte
// et un passage au fond. Le brancard se range le long de la table, côté couloir.
const tunnel = (id, name, prop) => mod(id, { w: 60, name, col: "#8A6FD1", floor: "scan", door: 28, build({ L, from, roll, put, m }) {
  put(prop, 2.4, 6); put("poster", 5, .9); put("tabliers", 11.4, 2.6); put("cabinet", 22, 1.4, 10, 4); put("chariot@E", 2.4, 40); put("poubelle", 40, 40, "sun"); put("vitre", 42.4, 13.6, 45.2); put("pupitre", 43.2, 17, 36); put("desk", 46, 1.4, 12.6, 5); put("screen", 52, 3.6, .75, "S"); put("tabouret", 52, 10.6, "sky"); put("marque", 14, 20, 34, 28, "#FFCB47");
  m.doors.push({ x: 28, w: 15 }, { x: 52, w: 10 });
  m.places.push({ kind: id, bed: [23.4, 17], tube: 13.4, z: 8, h: E, side: roll(E, 28, [28, 30.4], [23.4, 30.4]), foot: L(N, [34, 36], [37.4, 24]), pat: L(N, [30, 36], [35.4, 30], [35.4, 24.6], [24, 24]), op: from(52, O, [52, 38], [51.4, 23]) });
  m.spots.vie = [vie(from(52, O, [52, 38], [51.4, 31]), "read", "manip"), vie(L(N, [36, 36], [36.6, 10], [24, 9.4]), "gel", "ide")];
} });
tunnel("scan", "Scanner", "ct"); tunnel("irm", "IRM", "mri");
mod("labo", { name: "Laboratoire", col: "#8A6FD1", floor: "lab", build({ L, put, m }) {
  put("bench2", 1.6, 1.4, 20, 6); put("analyser", 2.2, 2.2); put("centrifugeuse", 16, 4.4, .8); put("tubes", 19.8, 5.4, .8, 4); put("hotte", 22.8, 1.2); put("fridge", 32.1, 1.2);
  put("paillasse", 9, 19, 20, 8.5); put("loupe", 14, 20.6, "N"); put("centrifugeuse", 19.6, 20.9); put("tubes", 10.8, 20.8); put("ecran", 20, 24.8, .82, "S"); put("tubes", 15, 26); put("loupe", 11.4, 25.6); put("tabouret_etage", 11.6, 30.4, "#B7A3E8"); put("pneumatique", 1, 32); put("frise", 8, 30, "points"); put("poubelle", 36.4, 34, "sun");
  m.plants = [[4.4, 42]]; m.spots = { bench: L(N, [20, 36], [32.6, 31], [32.6, 13], [8.6, 11.4]), desk: L(N, [20, 36], [20, 31]), vie: [fig(L(S, [20, 36], [32.6, 31], [32.6, 14.6], [14, 15.4]), "exam", "lab"), fig(L(O, [20, 36], [11, 37], [8, 35]), "look", "lab")] };
} });
mod("bloc", { w: 60, dw: 18, name: "Bloc opératoire", col: "#2B8F8A", floor: "bloc", door: 32, build({ from, put, bay, m }) { for (const [i, bx] of [12.8, 40].entries()) { put("optable", bx, 19.5); put("oplight", bx - 6.4, 6); put("anest", bx - 1, 3.4); put("monitor", bx + 6.6, 4.2); bay("bloc", bx, 19.5, { name: "Bloc " + (i + 1), z: 8.6, fixed: true, gap: 7.4, dc: 8, dw: 16, mon: [bx + 6.6, 4.2] }); } put("viewbox", 23.6, .9); put("inox", 24.4, 8, 6, 8); put("armoire", 51.4, 1.4, 7, 3.6); put("poubelle", 57, 31, "sun"); put("poubelle", 57, 35); put("horloge", 33.4, .9); m.spots.vie = [vie(from(48, N, [52.6, 36], [54.6, 9.4]), "care", "ide")]; } });
mod("blocS", { name: "Bloc opératoire", col: "#2B8F8A", floor: "bloc", door: 21, dw: 16, build({ L, put, bay, m }) { const bx = 13; put("optable", bx, 19.5); put("oplight", bx - 6.4, 6); put("anest", bx - 1, 3.4); put("monitor", bx + 6.6, 4.2); bay("bloc", bx, 19.5, { name: "Bloc 1", z: 8.6, fixed: true, gap: 7.4, dc: 8, dw: 16, mon: [bx + 6.6, 4.2] }); put("armoire", 31.4, 1.4, 7, 3.6); put("viewbox", 24, .9); put("inox", 31, 13.8, 7, 5); put("poubelle", 37, 29, "sun"); m.spots.vie = [vie(L(N, [28.4, 36], [28.4, 12], [32.6, 8.8]), "look", "ide")]; } });
// Le réveil : deux lits, et l'infirmière entre eux, qui les voit tous les deux.
mod("reveil", { w: 60, name: "Salle de réveil", col: "#2B8F8A", floor: "uhcd", build({ from, put, bed, m }) {
  for (const [i, bx] of [14, 46].entries()) { bed("reveil", bx, { gap: 8.6, dc: 4.9, e: 6.9, name: "Réveil " + (i + 1), mon: [bx - 8.6, 3] }); put("scope", bx - 8.6, 3); put("headwall", bx, 1.2, false); put("drippole", bx + 6.6, 4.6); }
  put("desk", 23.4, 1.6, 12, 6); put("screen", 29, 3.9, .75, "S"); put("tabouret", 29, 11.4, "teal"); put("poubelle", 3, 33, "sun"); put("chariot@N", 37.4, 43.6); put("poubelle", 37, 3);
  m.spots.vie = [vie(from(18.9, N, [26, 36], [29, 30], [29, 13.6]), "type", "ide")];
} });

/* ---------- Les étages ----------
   Trois lits dans soixante unités : huit de libres de chaque côté. Le chevet est toujours à droite du lit, contre le mur ; à gauche, le
   tabouret du visiteur, près de l'oreiller ; entre deux lits, un rideau replié. Près de la porte, un coin qui dit le métier du service. */
// Le chariot des repas attend près de la porte, hors du passage : repas dit où il est, repasPorteur où l'on s'y sert.
const repas = (m, from) => { m.spots.repas = [[4.4, 41.6]]; m.spots.repasPorteur = from(18.15, O, [14, 41], [9.6, 41.4]); };
const X3 = [13.05, 30, 46.95];
// Un poste de figurant : où, comment, qui. Assis, le chemin s'arrête à côté du siège : siege dit où l'on s'assoit, assis à quelle hauteur.
function fig(l, pose, qui, assis) { return { ...l, pose, qui, ...(assis && { assis, siege: l.in.at(-1), in: l.in.slice(0, -1) }) }; }
const litEtage = ({ put, from, roll, m }, bx, x = {}) => {
  const dx = bx + 5.1, l = (h, ...p) => from(dx, h, ...p), g = bx - 8.4, d = bx + 8.4; m.doors.push({ x: dx, w: 14 }); put("bed", bx - 4.5, 4); put("numero_lit", bx, 28.4, x.no || 1, x.teint || "#D79F5F");
  m.places.push({ kind: "lit", bed: [bx, 13.6], z: 5.3, fixed: true, h: S, cart: roll(S, bx, [bx, 13.6]), side: roll(S, bx + 8.5, [bx + 8.5, 21.5]), pat: l(O, [d, 28], [d, 22.8], [bx + 6.4, 18.6]), doc: l(O, [d, 28], [d, 21.4], [bx + 6.2, 17.2]), ide: l(E, [bx - 2, 28], [g, 27], [g, 16], [bx - 6.5, 11.6]), foot: l(N, [bx + .5, 35.5]),
    visiteur: x.debout ? fig(l(E, [bx - 2, 28], [g, 27], [bx - 7, 17.4]), "talk", "visiteur") : fig(l(S, [bx - 2, 28], [g, 27], [bx - 7, 15], [bx - 6.3, 7]), "sit", "visiteur", 4.6), mon: null, ...x });
};
const etage = (id, name, col, floor, beds, o) => mod(id, { w: 60, name, col, floor, build(k) {
  const { put } = k; for (const [i, bx] of beds.entries()) { const w = o.ward?.[i] || id; litEtage(k, bx, { ward: w, name: o.noms?.[i] || `${name}, lit ${i + 1}`, mon: o.scope ? [bx, 1.9] : null, no: i + 1, teint: o.teint || col, ...(o.debout && { debout: true }) }); put("tete_lit", bx, o.teint || col, o.scope ? 1 : 0, o.gaz ?? 1);
    if (o.chevet) { if (o.chevet[i] === "bebe") put("bercelonnette", bx + 6.95, 5); else put("chevet", bx + 4.85, o.scope ? 2.5 : 1.7, o.chevet[i]); put("tabouret_etage", bx - 6.3, 7, ["#FFCB47", "#5BB7E5", "#F4796B"][i]); } if (!o.nu && i < beds.length - 1 && o.chevet?.[i] !== "bebe") put("rideau_lit", bx + 8.47); }
  o.table?.forEach((t, i) => t != null && put("adaptable", beds[i], 20.4, t)); o.coin(k); } });
etage("rea", "Réanimation", "#D64C6B", "crit", X3, { scope: 1, debout: 1, nu: 1, coin({ put, from, m }) { // le respirateur à gauche, les pousse-seringues à droite ; de son bureau, l'infirmière voit les trois scopes
  for (const bx of X3) { put("ventil", bx - 6.9, 4.6); put("pousse_seringues", bx + 6.5, 4.2); } put("centrale", 1, 30.6); put("siege", 8.4, 37, "O", "#D64C6B"); put("frise", 6, 28, "coeurs");
  m.spots.vie = [fig(from(18.15, O, [14, 37], [8.4, 37]), "type2", "ide", 4.6), fig(from(35.1, N, [30, 31.5]), "write", "doc")]; } });
etage("cardio", "Cardiologie", "#D64C6B", "cardio", X3, { scope: 1, chevet: [1, 0, 2], table: [1, null, 0], coin({ put, from, m }) { // l'épreuve d'effort et l'électrocardiogramme
  put("velo_effort", 4.6, 33.4); put("chariot_ecg", 1.4, 38.4); put("frise", 6, 28, "coeurs"); m.spots.vie = [fig(from(18.15, O, [14, 39], [9.4, 40]), "write", "ide")]; } });
etage("chir", "Chirurgie", "#5B7FD6", "uhcd", X3, { chevet: [2, 1, 0], table: [null, 2, 1], coin({ put, from, m }) { // le chariot de pansements ; le premier lever se fait au déambulateur
  put("chariot_soins", 1.4, 31.4); put("frise", 6, 28, "points"); m.spots.vie = [fig(from(18.15, O, [14, 36], [9.6, 33]), "gel", "ide")]; repas(m, from); } });
etage("med", "Médecine", "#5B7FD6", "uhcd", X3, { teint: "#3FB8AF", chevet: [0, 1, 2], table: [2, 0, null], coin({ put, from, m }) { // l'ordinateur qui suit la visite, de lit en lit
  put("poste_mobile", 3.6, 32.6, "E"); put("frise", 6, 28, "points"); m.spots.vie = [fig(from(18.15, O, [14, 36], [8.4, 32.6]), "type", "ide")]; repas(m, from); } });
etage("geria", "Gériatrie", "#9C7A4B", "geria", X3.slice(0, 2), { chevet: [1, 0], table: [2, null], coin({ put, from, m }) { // le jour et l'heure en grand, deux fauteuils, un puzzle, les déambulateurs à portée
  put("rideau_lit", 38.47); put("mural", 47, .9, 7, .78, 1.42, "calendrier"); put("pendule", 41.6, .9); put("tapis", 42.6, 10, 16, 14.6, "#E6C9A0", "#F4E3C8"); put("armchair", 46, 7); put("armchair", 54.8, 7); put("table_basse", 44.2, 18.4, 7.6, 4.4, 1); put("deambulateur", 56.4, 21.6, "O", "#F4796B"); put("fauteuil_salon", 55, 33, "O"); put("deambulateur", 47.6, 35.4, "E"); put("leve_malade", 5, 36.6, "E"); put("frise", 6, 28, "fleurs"); m.plants = [[56, 42]];
  const s = (h, ...p) => from(35.1, h, [40, 30], ...p); m.spots.vie = [fig(s(S, [41, 24], [41, 15], [45, 14], [46, 7.4]), "sitRead", "patient", 4.5), fig(s(S, [41, 24], [41, 15], [54, 14], [54.8, 7.4]), "sitTricote", "patient", 4.5), fig(s(N, [47.6, 27]), "talk", "as")]; repas(m, from); } });
etage("pedia", "Pédiatrie", "#F2A33A", "pedia", X3.slice(0, 2), { chevet: [3, 4], coin({ put, from, m }) { // la savane au mur, les jouets, le tapis, la tente, le chevalet
  put("rideau_lit", 38.47); put("fresque", 40.6, 1.2, 18.4); put("toys", 43.6, 3); put("kids", 50.4, 20.4); put("tipi", 5, 36.6); put("tourner_etage", 44, 37.4, "E", "chevalet"); put("frise", 5, 31, "animaux");
  const s = (h, ...p) => from(35.1, h, [40, 31], ...p); m.spots.vie = [fig(s(E, [43, 28.8]), "play", "enfant"), fig(s(O, [51, 31], [50, 37.4]), "write", "enfant")]; } });
const change = ({ put, from, m }) => { put("table_langer", 1, 30); put("frise", 5, 28, "coeurs"); m.spots.vie = [fig(from(18.15, O, [14, 38], [9.4, 34]), "care", "ide"), fig(from(35.1, S, [26.6, 31]), "berce", "visiteur"), fig(from(35.1, S, [43.4, 31]), "berce", "visiteur")]; };
etage("mater", "Maternité", "#E77FA3", "mater", X3, { chevet: ["bebe", "bebe", "bebe"], coin(k) { change(k); k.m.spots.vie.length = 1; } }); // un berceau à droite de chaque lit, la table à langer à l'entrée
mod("psy", { name: "Psychiatrie", col: "#7C9A3C", floor: "psy", build(k) { // une chambre simple, sans rien de médical au mur, et de quoi parler
  const { put, from, m } = k; litEtage(k, 13.05, { ward: "psy", name: "Psychiatrie, lit 1" }); put("tete_lit", 13.05, "#D79F5F", 0, 0); put("chevet", 17.9, 1.7, 1); put("tabouret_etage", 6.75, 7, "#8FDCB8"); put("mural", 28, .9, 7, .92, 1.5, "arbre"); put("tapis", 25, 11.6, 13, 13.4, "#CFE0B0", "#E7F0D3"); put("sofa", 31.8, 8); put("table_basse", 27.4, 19.8, 7.4, 4.2, 2); put("rayon", 1, 30.4, 4, 12, 1); put("petit_objet", 3, 33, "radio"); put("petit_objet", 3, 39.6, "plante"); put("frise", 6, 28, "fleurs"); m.plants = [[36, 41]];
  const s = (...p) => from(18.15, S, [23.6, 28], [23.6, 14.6], ...p); m.spots.vie = [fig(s([29.4, 14.6], [29.4, 8.6]), "sitCoudes", "patient", 4.3), fig(s([33.4, 14.6], [33.4, 8.6]), "sitVoisin", "doc", 4.3)];
} });

// Dans un petit hôpital, les mères et les enfants partagent un étage.
etage("mere", "Mère-enfant", "#E77FA3", "mater", X3, { ward: ["mater", "mater", "pedia"], noms: ["Maternité, lit 1", "Maternité, lit 2", "Pédiatrie, lit 1"], chevet: ["bebe", "bebe", 3], coin: change });

/* ---------- Le jour : on vient, on repart ---------- */
const seance = (id, name, col, l, coin) => mod(id, { name, col, floor: "jour", build(k) {
  const { L, put, m } = k; for (const [i, x] of [10, 29].entries()) { const [kind, nom, machine] = l[i]; put("tete_lit", x, col, 0, kind === "dialyse" ? 1 : 0); put("recliner", x, 14); put(machine, x + 7, 8); m.places.push({ kind, name: `${nom}, fauteuil ${id === "jour" ? 1 : i + 1}`, sit: [x, 15], rec: true, z: 5.4, h: S, pat: L(S, [20, 38], [x, 33], [x, 26]), ide: L(E, [20, 37], [x - 6.4, 31], [x - 6.2, 14]) }); }
  coin(k); } });
const DIAL = ["dialyse", "Dialyse", "dialyzer"], CHIM = ["onco", "Oncologie", "drippole"];
seance("dialyse", "Dialyse", "#2C8FCB", [DIAL, DIAL], ({ L, put, m }) => { // on se pèse avant et après ; quatre heures assis, avec des couvertures et la radio
  put("mural", 16.6, .9, 6.6, .74, 1.3, "montagne"); put("scale", 35, 31); put("rayon", 1, 34, 4, 10.4, 0); put("petit_objet", 3, 36.4, "radio"); put("petit_objet", 3, 41.4, "linge"); put("poste_mobile", 31.6, 38.6, "O"); put("frise", 6, 28, "points"); put("poubelle", 37, 24.4, "sun");
  m.spots.vie = [fig(L(O, [20, 36], [9, 38]), "care", "as"), fig(L(E, [20, 36], [26.6, 38.6]), "type", "ide")]; });
seance("onco", "Oncologie", "#B06BC4", [CHIM, CHIM], ({ L, put, m }) => { // du thé, des foulards, un fauteuil pour celui qui accompagne
  put("mural", 16.8, .9, 6, .72, 1.3, "fleur"); put("tourner_etage", 1.1, 44.2, "E", "meuble_the", 10); put("tourner_etage", 3, 36.6, "E", "petit_objet", "foulards"); put("fauteuil_salon", 34.6, 32, "O"); put("table_basse", 31.6, 38.4, 7, 4, 2); put("frise", 6, 28, "fleurs");
  m.spots.vie = [fig(L(O, [20, 36], [28, 32], [34.2, 32]), "sitRead", "visiteur", 4.5), fig(L(O, [20, 36], [9.4, 37]), "souffleCafe", "visiteur")]; });
// Le petit hôpital a un seul hôpital de jour : un fauteuil de dialyse, un de chimiothérapie.
seance("jour", "Hôpital de jour", "#2C8FCB", [DIAL, CHIM], ({ L, put, m }) => {
  put("mural", 16.6, .9, 6.6, .74, 1.3, "mer"); put("scale", 35, 26); put("rayon", 1, 34, 4, 10.4, 0); put("petit_objet", 3, 36.4, "radio"); put("petit_objet", 3, 41.4, "linge"); put("fauteuil_salon", 34.6, 36.6, "O"); put("frise", 6, 28, "points");
  m.spots.vie = [fig(L(O, [20, 36], [9, 38]), "care", "as"), fig(L(O, [20, 36], [28, 36.6], [34.2, 36.6]), "sitRead", "visiteur", 4.5)]; });
mod("consult", { name: "Consultation", col: "#3A9E6E", floor: "cc", door: 26, build({ L, put, m }) {
  put("couch", 2, 16, 19, 7); put("desk", 25, 1.8, 13.4, 6); put("screen", 32, 4.1, .75, "S"); put("tabouret", 32, 11.4, "green"); put("cabinet", 2, 1.4, 10, 4); put("poster", 15.6, .9); put("chair@O", 35.4, 25); put("scale", 34, 31.6); put("poubelle", 3, 27.4); m.plants = [[4, 40]];
  m.places.push({ kind: "consult", name: "Consultation", sit: [11.5, 22.4], z: 5.6, h: S, pat: L(S, [22, 37], [11.6, 35], [11.5, 28.6]), doc: L(O, [24, 34], [18.6, 27.4]) });
  m.spots.parent = [{ ...L(O, [26, 36], [30, 25]), pos: [35.4, 25], z: 4.5 }]; m.spots.vie = [vie(L(N, [26, 36], [25.4, 20], [32, 13.6]), "type", "doc")];
} });
mod("kine", { name: "Rééducation", col: "#3A9E6E", floor: "cc", build({ L, put, m }) { // les barres face au miroir, la table, l'escalier, les ballons
  put("miroir", 5, .9, 8); put("bars", 9, 6); put("mat", 28, 5); put("rack", 16, 1.2); put("mural", 29.6, .9, 5.4, .66, 1.36, "anatomie"); put("escalier_reeduc", 27, 34.6); put("ballBig", 9, 41); put("frise", 29, 36, "points");
  m.places.push({ kind: "kine", name: "Rééducation", sit: [32, 13], z: 4.6, h: S, chair: L(S, [20, 38], [22, 33], [22, 21]), pat: L(S, [20, 38], [23, 31], [32, 28.6], [32, 25]) });
  m.spots = { bars: L(N, [20, 36], [9, 33]), end: L(N, [20, 36], [9, 33], [9, 9]), coach: L(E, [20, 36], [21.4, 12]), vie: [fig(L(S, [20, 36], [24, 30.6], [36, 30.6]), "talk", "manip")] };
} });

/* ---------- Ce qui fait tourner la maison ---------- */
mod("poste", { name: "Poste de soins", col: "#2C8FCB", floor: "poste", build({ L, put, m }) {
  put("desk", 4, 9, 32, 6); for (const x of [9, 20, 31]) put("screen", x, 11.4, .75, "N"); put("board", 20, 1.6); put("poubelle", 3.4, 43.4); put("chariot@E", 2.4, 40.4); put("armoire@E", 1.4, 31.6, 7, 3.6); m.plants = [[36.2, 36]];
  m.spots = { home: [[9, 5.6], [20, 5.6], [31, 5.6]].map(([x, y]) => L(S, [20, 34], [38, 30], [38, 5.6], [x, y])).concat([[10, 21.4], [15, 21.4], [25, 21.4], [33, 21.4]].map(([x, y]) => L(N, [20, 34], [x, 30], [x, y]))), vie: [vie(L(O, [20, 37.5], [9.6, 37.5]), "write", "ide")] };
} });
mod("pharma", { name: "Pharmacie", col: "#7C9A3C", floor: "lab", build({ L, put, m }) { // devant le comptoir on demande, derrière on prépare ; on passe par la droite
  put("armoire_tiroirs", 1.2, 1.2, 12); put("armoire_tiroirs", 13.6, 1.2, 12); put("fridge", 26, 1.2); put("croix_pharma", 36.4, .9); put("counter", 1.6, 19, 29, 5); put("screen", 24, 21, 1.05, "N"); put("petit_objet", 14.6, 20.6, "balance", 1.02); put("bacs_retrait", 7, 19.3); put("frise", 26, 34, "points");
  m.spots = { pick: [L(N, [20, 34], [13, 29.4]), L(N, [20, 34], [21.6, 29.4])], in: L(S, [33.4, 30.4], [34.8, 14]), shelf: [[7, 9.6], [21, 9.6], [29.5, 9.6]], vie: [fig(L(S, [33.4, 30.4], [34.8, 14], [9.4, 13.8]), "care", "lab"), fig(L(N, [20, 34], [27.4, 29.6]), "idle", "visiteur")] };
} });
mod("pause", { name: "Salle de pause", col: "#7C9A3C", floor: "pause", build({ L, put, m }) { // le café, une table, le canapé, le tableau de l'équipe, et le baby-foot
  put("cabinet", 2, 1.4, 12, 4.4, "coffee"); put("fridge", 16.5, 1.2); put("sofa", 31, 8); put("tableau_liege", 26.4, .9, 9); put("roundtable", 12.4, 26, 4.6); put("chaise", 12.4, 17.8, "S"); put("chaise", 12.4, 34.2, "N"); put("chaise", 4.6, 26, "E"); put("tourner_etage", 25.4, 36.4, "E", "babyfoot"); put("frise", 6, 18, "fleurs"); m.plants = [[4.2, 41.4]];
  const s = (h, ...p) => L(h, [22, 34], ...p); m.spots = { seats: [s(S, [21.2, 28], [21.2, 14.6]), s(O, [21.2, 28], [20.8, 20.6]), s(O, [20.6, 27.4])], vie: [fig(s(S, [21.2, 28], [18, 17], [12.4, 17.8]), "sitCafe", "ide", 4.5), fig(s(N, [17.8, 36.4], [12.4, 34.2]), "sitTalk", "as", 4.5), fig(s(S, [21.2, 27], [24.6, 22.8], [31.4, 24.4]), "look", "br"), fig(s(N, [22, 41.4], [31.4, 41.4]), "youpi", "doc")] };
} });
// Les brancards : quatre places peintes contre le mur, le passage libre devant ; à droite, le linge, le café, et l'équipe autour de sa table.
mod("logis", { w: 80, name: "Brancards", col: "#5D6E82", floor: "linge", open: true, build({ from, roll, put, m }) {
  for (const bx of [5.9, 15.9, 25.9, 35.9]) m.places.push({ kind: "dock", name: "Brancards", bed: [bx, 14.4], h: S, cart: roll(S, bx, [bx, 14.4]) }); put("quai", .9, 4, 10); put("board", 21, 1.6);
  put("shelf", 41, 1.2, 5.4, 3.4); put("vending", 47, 1.2); put("cabinet", 58, 1.4, 12, 4.4, "coffee"); put("poubelle", 73, 3); put("mangeDebout", 56, 27); put("sofa@O", 74.6, 19); put("parc", 74.6, 38.6); put("roulant@O", 74.6, 38.6); m.plants = [[76, 5.6], [75.8, 30]];
  m.spots = { home: [[[48, 40], [50.2, 31], N + .5], [[64, 40], [62.8, 25.4], O], [[67, 40], [67, 21], O], [[67, 40], [69, 14], [64, 10.4], N], [[67, 40], [67, 34.4], O], [[43, 40], [43, 36], E], [[48, 40], [48, 24], [51.2, 21.6], (S + E) / 2]].map((q) => from(53, q[q.length - 1], ...q.slice(0, -1))),
    vie: [{ ...vie(from(53, O, [67, 40], [69.6, 20.6]), "sitCafe", "agent"), pos: [74.8, 20.9], z: 4.3 }, vie(from(53, N, [67, 40], [67, 14], [62, 10]), "drink", "agent")] };
} });
/* ---------- Ce qui complète un étage, selon la place qui reste ---------- */
mod("patio", { w: 60, name: "Patio", col: "#4E9F5B", floor: "patio", build({ L, put, m }) { // une fontaine au milieu, deux bancs, des massifs, le potager de la rééducation
  put("allee", 26, 32, 8, 14); put("allee", 12, 32, 14, 4); put("allee", 34, 32, 10, 4); put("allee", 12, 12, 4, 20); put("fontaine_patio", 30, 23.6); put("banc_jardin", 6, 21, "E"); put("banc_jardin", 48.4, 11, "S"); put("massif", 1.6, 1.4, 21, 4); put("massif", 38, 1.4, 20, 4); put("potager", 45, 34, 12, 5);
  m.trees = [["treeCherry", 30, 9, .72], ["bush", 6, 40.4, .6], ["bush", 17, 41, .5]]; const s = (h, ...p) => L(h, [30, 36], ...p); m.spots = { flaner: [s(E, [16, 33], [14.5, 22]), s(O, [41.4, 31.6], [43.4, 22]), s(N, [38.6, 32])], vie: [fig(s(E, [14, 33], [13, 17], [6, 17]), "sitRead", "visiteur", 4.6), fig(s(S, [42.6, 31], [44.4, 17], [44.4, 10.8]), "sitPhone", "ide", 4.6), fig(s(S, [42.6, 31], [51, 29.6]), "care", "visiteur")] };
} });
mod("familles", { name: "Salon des familles", col: "#9C7A4B", floor: "geria", build({ L, put, m }) { // on attend des nouvelles : l'aquarium, du thé, de quoi s'asseoir ensemble ou seul
  put("sofa", 9, 8); put("mural", 5, .9, 7, .92, 1.5, "mer"); put("aquarium", 17, 1.2); put("armchair", 34.5, 7); put("tapis", 3, 12.2, 15, 11, "#CFE0B0", "#E7F0D3"); put("table_basse", 10, 15.4, 7, 4.2, 0); put("roundtable", 31, 27, 3.6); put("chaise", 31, 19.8, "S"); put("chaise", 31, 34.2, "N"); put("tourner_etage", 1.1, 42, "E", "meuble_the", 11); put("frise", 6, 26, "fleurs"); m.plants = [[4.4, 43]];
  const s = (h, ...p) => L(h, [20, 34], ...p); m.spots = { seats: [s(N, [21.6, 28], [21, 10.6]), s(E, [23.4, 27]), s(O, [9, 37])], vie: [fig(s(S, [22, 28], [25.6, 18], [31, 19.8]), "sitCafe", "visiteur", 4.5), fig(s(N, [21.6, 28], [21, 10.6]), "look", "enfant"), fig(s(O, [9, 36.6]), "souffleCafe", "visiteur")] };
} });
mod("reserve", { name: "Réserve", col: "#5D6E82", floor: "linge", build({ L, put, m }) { // les rayons du fond, le linge propre à gauche, les chariots, l'arrivage près de la porte
  put("shelf", 2, 1.4, 11, 3.6); put("shelf", 14.5, 1.4, 11, 3.6); put("shelf", 27, 1.4, 11, 3.6); put("escabeau", 22.6, 5.8); put("rayon", 1, 14, 4, 21, 0); for (const [y, k] of [[17, "linge"], [22.4, "gants"], [27, "linge"], [32, "linge"]]) put("petit_objet", 3, y, k); put("linen", 27, 16.4); put("linen", 31.4, 25.4); put("cartons", 31.4, 36); put("bouteilles_o2", 1.2, 40.6);
  m.spots = { vie: [fig(L(E, [20, 36], [22.6, 19]), "care", "as"), fig(L(O, [20, 36], [9.4, 24.6]), "look", "agent"), fig(L(E, [20, 36], [27.4, 39.4]), "write", "agent")] };
} });
/* ---------- Les autres services ----------
   Du décor : le moteur n'y envoie personne, mais on y entre. visite : où se tient celui qui vient ; agent : où travaille celui qui y est. */
const salle = (id, name, col, floor, o, build) => mod(id, { name, col, floor, deco: true, ...o, build });
salle("isolement", "Isolement", "#D64C6B", "crit", {}, ({ L, put, m }) => { // derrière la vitre : on s'habille avant d'entrer, on jette en sortant
  put("tete_lit", 13.1, "#D64C6B"); put("bed", 8.6, 4); put("monitor", 21.8, 4.6); put("cabinet", 26.8, 1.4, 12, 4.4); put("cloison_vitree", 1, 31, 12); put("cloison_vitree", 28, 31, 11); put("patere", 28.6, 37); put("poubelle", 36.4, 27, "sun"); put("chariot_soins", 2, 36); put("frise", 6, 27, "points");
  m.spots = { visite: L(O, [20, 36], [22.6, 27], [22.4, 15]), agent: L(N, [20, 36], [23, 29], [32, 10.4]), lits: [[13.1, 13.6]], vie: [fig(L(O, [20, 36], [10.6, 38.4]), "gel", "ide"), fig(L(N, [20, 36], [25, 35.4]), "wrap", "doc")] };
});
salle("platre", "Salle de plâtre", "#E58A2E", "platre", {}, ({ L, put, m }) => { // le divan, le chariot à portée, les clichés au mur, les béquilles pour repartir, et le squelette
  put("viewbox", 4, .9); put("bequilles", 15.4, 1.2); put("cabinet", 25.4, 1.4, 13, 4.4); put("couch", 3, 15, 19, 7); put("platrier", 28.6, 15); put("chaise", 6.4, 33); put("squelette", 32.6, 30); put("poubelle", 37, 26); put("frise", 6, 30, "points");
  m.spots = { visite: L(N, [20, 36], [16, 27]), agent: L(O, [20, 36], [24.6, 30], [24.6, 18.4]), vie: [fig(L(S, [20, 37], [11.6, 35.6], [6.4, 33]), "sitPhone", "visiteur", 4.5)] };
});
salle("echo", "Échographie", "#8A6FD1", "radio", { door: 26 }, ({ L, put, m }) => { // le divan, l'appareil à la tête, l'écran au mur pour que les parents voient aussi
  put("mural", 2.4, .9, 5, .66, 1.3, "bebe"); put("tele", 11, .9); put("couch", 2, 14, 19, 7); put("echographe", 26, 14); put("desk", 25, 1.8, 13, 5); put("screen", 32, 3.8, .75, "S"); put("chaise", 5, 33); put("rayon", 32, 22, 6.6, 4, 0); put("petit_objet", 34, 24, "linge"); put("petit_objet", 37.2, 24, "gel"); put("frise", 6, 30, "coeurs"); m.plants = [[37, 41.6]];
  m.spots = { visite: L(N, [24, 36], [12, 28]), agent: L(O, [26, 36], [25.8, 23]), vie: [fig(L(S, [24, 37], [10.2, 35.6], [5, 33]), "sit", "visiteur", 4.5)] };
});
salle("endo", "Endoscopie", "#2B8F8A", "bloc", {}, ({ L, put, m }) => { // le divan, la colonne en face, les endoscopes qui sèchent dans leur armoire
  put("cabinet", 1.4, 1.4, 12, 4.4); put("armoire_endo", 14.6, 1.2); put("inox", 25.6, 1.8, 13, 4, 0); put("paniers", 27, 2.4); put("couch", 3, 14, 19, 7); put("colonne", 31.2, 16.2); put("chariot_soins", 31.6, 32, "#2B8F8A"); put("chaise", 5.6, 33); put("poubelle", 36.8, 24, "sun"); put("frise", 6, 30, "points");
  m.spots = { visite: L(N, [20, 36], [12, 28]), agent: L(O, [20, 36], [25.6, 30], [25.8, 21.6]), vie: [fig(L(E, [20, 36], [27.4, 34.6]), "care", "ide"), fig(L(S, [20, 37], [10.8, 35.6], [5.6, 33]), "sit", "visiteur", 4.5)] };
});
salle("steri", "Stérilisation", "#5D6E82", "lab", {}, ({ L, put, m }) => { // du sale au propre : on lave, on emballe sur l'îlot, l'autoclave cuit, le stérile attend sur ses rayons
  put("autoclave", 2, 1.4); put("autoclave", 11.6, 1.4); put("inox", 25, 1.8, 13, 5, 0); put("paniers", 26.6, 2.8); put("inox", 6, 22, 17, 5, 0); put("paniers", 7, 23.2, .87, 3); put("petit_objet", 20.4, 24.4, "gants", .87); put("linen", 31.4, 16.4); put("linen", 31.4, 26); put("rayon", 1, 31, 4, 13, 3); put("petit_objet", 3, 34, "linge"); put("petit_objet", 3, 40, "gants"); put("frise", 10, 29, "points");
  m.spots = { visite: L(N, [20, 36], [26, 30.6]), agent: L(N, [20, 36], [27, 30], [27, 15], [16, 13.2]), vie: [fig(L(N, [20, 36], [13, 31.4]), "wrap", "as"), fig(L(O, [20, 37], [9.2, 37.6]), "look", "as")] };
});
salle("brules", "Brûlés", "#D64C6B", "crit", {}, ({ L, put, m }) => { // le bain, et le lève-malade qui y mène depuis le lit
  put("baignoire", 3, 4); put("mural", 4.6, .9, 6, .84, 1.42, "mer"); put("tete_lit", 24.6, "#D64C6B"); put("bed", 20.1, 4); put("monitor", 33.4, 4.6); put("drippole", 15.8, 4.6); put("leve_malade", 7.4, 32, "N"); put("chariot_soins", 32.6, 32.4, "#D64C6B"); put("poubelle", 36.4, 39.6, "sun"); put("frise", 24, 42, "points");
  m.spots = { visite: L(O, [20, 36], [33.6, 28], [33.6, 17]), agent: L(O, [20, 36], [15.8, 28], [15.6, 14]), lits: [[24.6, 13.6]], vie: [fig(L(E, [20, 36], [28, 35]), "care", "ide")] };
});
salle("uhcd", "UHCD", "#5B7FD6", "uhcd", { w: 60, dw: 18 }, ({ L, put, m }) => { // une nuit de surveillance, trois lits
  for (const [i, bx] of X3.entries()) { put("tete_lit", bx, "#5B7FD6"); put("bed", bx - 4.5, 4); put("chevet", bx + 4.85, 1.7, i); put("tabouret_etage", bx - 6.3, 7, ["#FFCB47", "#5BB7E5", "#F4796B"][i]); if (i < 2) put("rideau_lit", bx + 8.47); }
  put("poste_mobile", 4, 34, "E"); put("rayon", 1, 38, 4, 7, 0); put("petit_objet", 3, 41.4, "linge"); put("chariot_soins", 52.6, 32); put("poubelle", 57, 41.6, "sun"); put("frise", 6, 30, "points");
  m.spots = { visite: L(E, [30, 36], [38.4, 29], [38.4, 20]), agent: L(O, [30, 36], [21.6, 29], [21.6, 20]), lits: X3.map((x) => [x, 13.6]), vie: [fig(L(O, [28, 38], [8.8, 34]), "type", "ide"), fig(L(S, [30, 36], [38.4, 28], [39.6, 15], [40.65, 7]), "sit", "visiteur", 4.6), fig(L(E, [32, 38], [48.2, 34]), "gel", "doc")] };
});
salle("palliatif", "Soins palliatifs", "#9C7A4B", "geria", {}, ({ L, put, m }) => { // une chambre qui ressemble à une maison : la musique, un tableau, deux fauteuils pour les proches
  put("tete_lit", 13.1, "#D79F5F", 0, 0); put("bed", 8.6, 4); put("chevet", 17.95, 1.7, 0); put("tabouret_etage", 6.8, 7, "#F4796B"); put("mural", 24, .9, 9, .74, 1.38, "montagne"); put("tapis", 23.6, 13, 15, 16, "#E6C9A0", "#F4E3C8"); put("armchair", 30.8, 10); put("lampadaire", 36.8, 5); put("fauteuil_salon", 34.8, 27.6, "O"); put("table_basse", 24.2, 20.4, 6, 4, 2); put("rayon", 1, 30, 4, 13, 1); put("tourner_etage", 1.2, 35, "E", "tourne_disque"); put("petit_objet", 3, 39.6, "plante"); put("frise", 14, 28, "fleurs"); m.plants = [[36.4, 41]];
  m.spots = { visite: L(O, [20, 36], [22, 27], [22, 17]), sieges: [fig(L(S, [20, 36], [21.4, 28], [21.4, 17.4], [27, 16.4], [30.8, 10.4]), "sitRead", "visiteur", 4.5)], lits: [[13.1, 13.6]], vie: [fig(L(O, [20, 36], [26.4, 33], [28.8, 30], [34.4, 27.6]), "sitTricote", "visiteur", 4.5), fig(L(O, [20, 36], [9, 34]), "look", "visiteur")] };
});
salle("vaccin", "Vaccination", "#3A9E6E", "tri", {}, ({ L, put, m }) => { // on montre son carnet, on s'assoit, on relève sa manche ; des jeux pour ceux qui attendent
  put("desk", 1.6, 5, 14, 6); put("screen", 5.6, 7.3, .75, "S"); put("mural", 2.4, .9, 7, .82, 1.36, "abc"); put("cabinet", 18, 1.4, 12, 4.4); put("fridge", 31.6, 1.4); put("chaise", 11, 24); put("chaise", 31, 24); put("chariot_soins", 33, 32.4, "#8FDCB8"); put("rayon", 1, 30.4, 4, 13, 4); put("petit_objet", 3, 34, "livres"); put("frise", 14, 29, "animaux"); put("poubelle", 37, 27.4, "sun");
  m.spots = { visite: L(N, [20, 36], [22, 28], [21.6, 14.6]), agent: L(O, [20, 36], [18, 25]), vie: [fig(L(S, [20, 37], [15.6, 30], [11, 24]), "sitTap", "visiteur", 4.5), fig(L(E, [20, 36], [28.6, 34.4]), "care", "ide"), fig(L(O, [20, 37], [9, 37.6]), "look", "enfant")] };
});
salle("culte", "Lieu de recueillement", "#9C7A4B", "geria", {}, ({ L, put, m }) => { // du silence, une lumière de couleur, aucun signe d'un culte plutôt que d'un autre
  put("vitrail", 14, .9); put("recueil", 20, 5); put("tapis", 16.8, 9, 6.6, 33, "#D9C2E8", "#EBDDF3"); for (const y of [17, 26]) { put("banc", 2.6, y, 13); put("banc", 24.4, y, 13); } put("lampadaire", 5, 5); put("lampadaire", 35, 5); m.plants = [[4.6, 41], [35.4, 41]];
  m.spots = { visite: L(N, [20, 36], [20, 11.8]), sieges: [fig(L(N, [20, 36], [20, 14], [9, 14], [8, 18.6]), "sitPriere", "visiteur", 4.5), fig(L(N, [20, 36], [20, 14], [31, 14], [32, 18.6]), "sitCoudes", "visiteur", 4.5)], vie: [fig(L(N, [20, 36], [20, 23.4], [31, 23.2], [31, 27.6]), "sitPriere", "visiteur", 4.5)] };
});
salle("cafet", "Cafétéria", "#E58A2E", "pause", { w: 60, dw: 18 }, ({ L, put, m }) => { // derrière le comptoir, le café et le frais ; devant, on choisit ; puis on s'assoit, à trois tables
  put("cabinet", 3, 1.4, 14, 4.4, "coffee"); put("fridge", 18, 1.2); put("ardoise", 26.4, .9); put("fountain", 36, 1.2); put("vending", 47, 1.2); put("vitrine", 3, 16.2, 22);
  put("roundtable", 42, 24.6, 4.6); put("chaise", 42, 16.8); put("chaise", 50, 24.6, "O"); put("roundtable", 54, 38, 4); put("chaise", 54, 30.6); put("chaise", 46.6, 38, "E"); put("roundtable", 7, 37, 4); put("chaise", 7, 29.4); put("chaise", 14.4, 37, "O"); m.plants = [];
  const s = (h, ...p) => L(h, [30, 36], ...p); m.spots = { visite: s(N, [19, 30], [14, 26.8]), agent: s(S, [30, 11.4], [12, 11.4]), sieges: [fig(s(S, [34.4, 28], [34.6, 17], [42, 17.2]), "sitCafe", "visiteur", 4.5)], distrib: s(N, [34.4, 28], [34.6, 9.6], [51.6, 9.8]), vie: [fig(s(O, [38, 33], [47, 31.6], [50, 24.6]), "sitMange", "ide", 4.5), fig(s(E, [41.2, 37], [46.6, 38]), "sitPhone", "visiteur", 4.5), fig(s(O, [20, 36], [14.4, 37]), "sitRead", "visiteur", 4.5), fig(s(N, [22, 30], [20.8, 26.8]), "look", "visiteur")] };
});
salle("admissions", "Admissions", "#2C8FCB", "hall", {}, ({ L, put, m }) => { // deux guichets, la file, les brochures ; derrière, les dossiers et le copieur
  put("shelf", 2, 1.4, 12, 3.4); put("mural", 17, .9, 9, .8, 1.36, "horaires"); put("copieur", 30, 1.6); put("counter", 1.6, 14, 28, 5); put("screen", 8, 16, 1.05, "N"); put("screen", 21, 16, 1.05, "N"); put("chaise", 4.4, 33); put("chaise", 10, 33); put("file_attente", 19, 28, 8); put("presentoir_etage", 33.6, 38); put("frise", 22, 40, "points");
  m.spots = { visite: L(N, [20, 36], [14.6, 30], [14.6, 24.6]), agent: L(S, [30, 32], [34.6, 26], [34.6, 11], [15, 10]), vie: [fig(L(S, [20, 38], [15, 36.4], [10, 33]), "sitPhone", "visiteur", 4.5), fig(L(E, [22, 36], [29.4, 39.4]), "read", "visiteur"), fig(L(N, [22, 36], [23, 32.4]), "idle", "visiteur")] };
});
salle("cadres", "Bureau des cadres", "#5D6E82", "poste", {}, ({ L, put, m }) => { // le planning au mur, deux bureaux, une petite table pour les réunions, un canapé
  put("board", 20, 1.6); put("desk", 2.4, 6.6, 14, 6); put("desk", 23.6, 6.6, 14, 6); put("screen", 7, 8.9, .75, "S"); put("screen", 28, 8.9, .75, "S"); put("petit_objet", 14.6, 11, "cadre", .75); put("petit_objet", 32.4, 8.4, "lampe", .75); put("sofa", 8.6, 25.6); put("roundtable", 32, 29, 3.2); put("chaise", 25.8, 29, "E"); put("chaise", 32, 35.4, "N"); put("rayon", 1, 33, 4, 11, 2); put("petit_objet", 3, 36, "plante"); put("petit_objet", 3, 40.4, "livres"); m.plants = [[36.4, 20.6]];
  m.spots = { visite: L(N, [18.4, 36], [18.2, 24], [19.6, 18]), agent: L(N, [18.4, 36], [18.2, 22], [28, 17.4]), vie: [fig(L(S, [20, 37], [10.4, 32.6], [10.2, 26.2]), "sitPhone", "adm", 4.3), fig(L(E, [20, 37], [22.8, 34.6], [25.8, 29]), "sitTalk", "adm", 4.5)] };
});
salle("archives", "Archives", "#5D6E82", "linge", {}, ({ L, put, m }) => { // les hauts rayons au fond, les bas devant ; une table et une lampe pour lire, le copieur
  put("shelf", 2, 1.4, 17.4, 3.6); put("shelf", 20.6, 1.4, 17.4, 3.6); put("rayon", 2, 15, 13, 4, 2); put("rayon", 25, 15, 13, 4, 2); for (const [x, k] of [[5, "livres"], [11.6, "linge"], [28, "livres"], [34.4, "plante"]]) put("petit_objet", x, 17, k === "linge" ? "cadre" : k); put("escabeau", 33.4, 5.8); put("desk", 1.4, 28, 11, 6); put("petit_objet", 3.4, 29.6, "lampe", .75); put("chaise", 10.6, 38.4, "N"); put("copieur", 31, 23.4); put("cartons", 31.4, 37.6, 4);
  m.spots = { visite: L(N, [20, 36], [20, 22]), agent: L(N, [20, 36], [20, 10]), vie: [fig(L(N, [20, 36], [29, 34], [34, 33.4]), "read", "adm")] };
});
salle("mortuaire", "Chambre mortuaire", "#5D6E82", "linge", {}, ({ L, put, m }) => { // sobre : on y vient dire au revoir, assis, dans une lumière douce
  put("casiers", 2.4, 1.4, 3); put("mural", 28, .9, 8, .74, 1.36, "montagne"); put("lampadaire", 25.6, 4.2); put("tapis", 21.6, 13, 17, 17, "#CBD5DE", "#E4EAEF"); put("armchair", 28, 11.4); put("fauteuil_salon", 34.7, 26.4, "O"); put("table_basse", 25.4, 24.4, 6, 4, 2); put("rayon", 1, 25, 4, 12, 1); put("petit_objet", 3, 28, "plante"); put("petit_objet", 3, 33.4, "cadre"); m.plants = [[36.4, 40.6], [4.4, 41.6]];
  m.spots = { visite: L(N, [20, 36], [19, 22]), sieges: [fig(L(S, [20, 36], [20, 20], [28, 18.6], [28, 11.8]), "sitPriere", "visiteur", 4.5)], vie: [fig(L(O, [20, 36], [21, 20], [30, 18.8], [34, 20], [34.3, 26.4]), "sitCoudes", "visiteur", 4.5)] };
});
salle("samu", "Régulation SAMU", "#F0605F", "poste", { w: 60, dw: 18 }, ({ L, put, m }) => { // la carte et les appels au mur, trois postes, la table de crise, un canapé pour l'équipe de garde
  put("shelf", 2, 1.4, 14, 3.4); put("carte_murale", 19, .95); put("cabinet", 48.6, 1.4, 10, 4.4, "coffee"); for (const [x, a] of [[3, 8.8], [23, 8.8], [43, 3.2]]) { put("desk", x, 19, 12, 6); put("screen", x + 3.2, 21.4, .75, "N"); put("screen", x + 8.8, 21.4, .75, "N"); put("siege", x + a, 15.2, "S", "#F4796B"); }
  put("table_carte", 4, 33); put("tourner_etage", 54.6, 35.6, "O", "sofa"); m.plants = [[43.6, 42.6], [4.4, 28.4]];
  const s = (h, ...p) => L(h, [30, 36], ...p), n = [19, 28.4]; m.spots = { visite: s(N, [30, 30]), agent: fig(s(S, n, [18, 14.8], [11.8, 15.2]), "sitPhone", "doc", 4.6), vie: [fig(s(S, [39, 28.4], [38, 14.8], [31.8, 15.2]), "type2", "adm", 4.6), fig(s(S, [39, 28.4], [40, 14.8], [46.2, 15.2]), "type2", "adm", 4.6), fig(s(O, [21.6, 37]), "look", "doc"), fig(s(O, [44, 34], [48.6, 34], [54, 33.2]), "sitCafe", "br", 4.3)] };
});
export const DECO = Object.values(MODULES).filter((m) => m.deco).map((m) => m.id);
export const ALL = Object.keys(MODULES);
