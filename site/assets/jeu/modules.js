// Les salles de l'hôpital, une par une. Chaque salle est un module : le même toujours, posé où l'on veut (hopital.js).
// Blender en modélise le décor (art/kit.py, à partir de art/kit.json) ; le jeu y lit où chacun se tient.
//
// Repère d'une salle, en unités de 10 cm : x vers la droite, y vers nous. Le mur du fond est en y = 0, le mur des portes en
// y = 46, et le bout de couloir devant va de y = 46 à y = 72. La largeur est un multiple de 20.
export const D = 46, CORR = 26, PITCH = D + CORR, AXIS = D + CORR / 2;
const N = -Math.PI / 2, S = Math.PI / 2, E = 0, O = Math.PI;
export const MODULES = {};

const mod = (id, o) => {
  const m = { id, w: 40, dw: 15, props: [], places: [], spots: {}, doors: [], ...o }; m.door ??= m.w / 2; MODULES[id] = m;
  // Un lieu : par quelle porte on y entre (nx, sur l'axe du couloir), les points du chemin, le cap une fois arrivé.
  const from = (nx, h, ...pts) => ({ h, nx, in: [[nx, 42], ...pts] }), L = (h, ...pts) => from(m.door, h, ...pts), roll = (h, nx, ...pts) => ({ h, nx, roll: true, in: pts });
  const put = (t, ...a) => m.props.push({ t, a });
  // Une place couchée, la tête au fond, derrière sa propre porte vitrée. Le brancard y va tout droit, la tête la première, poussé
  // côté pieds ; celui qui amène quelqu'un se range à côté (side), à gap du premier.
  const bay = (kind, bx, by, x = {}) => {
    const g = x.gap || 8.6, c = x.z === 5.3 ? 6.5 : 5.8, dx = bx + (x.dc ?? 4.3), l = (h, ...p) => from(dx, h, ...p); m.doors.push({ x: dx, w: x.dw || 17.4 });
    m.places.push({ kind, bed: [bx, by], z: 6.6, h: S, cart: roll(S, bx, [bx, by]), side: roll(S, bx + g, [bx + g, x.sy || by]), pat: l(O, [bx + 6.4, 35], [bx + 6.4, by + 5]), doc: l(O, [bx + 6.2, 35], [bx + 6.2, by + 3.6]), ide: l(E, [bx - c, 35], [bx - c, by - 2]), foot: l(N, [bx + .5, 35.5]), ...x });
  };
  const bed = (kind, bx, x = {}) => { bay(kind, bx, 13.6, { z: 5.3, fixed: true, gap: 8.5, sy: 21.5, dc: 5.1, dw: 14, ...x }); put("bed", bx - 4.5, 4); };
  o.build({ L, from, roll, put, bay, bed, m }); delete m.build; if (!m.doors.length && !m.open) m.doors.push({ x: m.door, w: m.dw }); return m;
};

/* ---------- Le sas des ambulances : on y arrive, et on y attend une place à l'abri, chacun sur son emplacement ---------- */
mod("sas", { w: 80, name: "Ambulances", col: "#F0605F", floor: "crit", open: true, build({ roll, put, m }) {
  const l = [6, 19, 32, 45, 58, 71]; m.spots.bays = [2, 3, 1, 4, 0, 5].map((i) => roll(S, l[i], [l[i], 16.5])); for (const x of l) put("bayslot", x, 17.5); for (const x of [9, 28, 47, 66]) put("headwall", x, 1.6, false);
} });

/* ---------- Le hall : ouvert sur les deux couloirs qui l'encadrent ---------- */
mod("hall", { w: 60, name: "Accueil", col: "#2C8FCB", floor: "hall", open: true, door: 50, build({ L, put, m }) {
  put("counter", 5, 8, 30, 5); put("screen", 14, 10, 1.05, "N"); put("screen", 27, 10, 1.05, "N"); put("callboard", 39.5, 2.4);
  m.seats = []; for (const [r, c] of [25, 37].entries()) for (const [k, x0] of [3, 23].entries()) { put("bench", x0, c); for (let i = 0; i < 3; i++) { const sx = x0 + 3.3 + i * 6.2; m.seats.push({ row: r * 2 + k, i, pos: [sx, c], loc: { h: S, nx: 50, in: [[50, 50], [44.6, c + 6.3], [sx, c + 6.3]] } }); } }
  m.stands = [8, 16, 24, 32, 40].map((x) => ({ pos: [x, 47.6], stand: true, loc: { h: S, nx: x, in: [[x, 47.6]] } }));
  put("vending", 21, .9); put("fountain", 33, 1);
  m.spots = { desk: { h: N, nx: 50, in: [[50, 17.8], [14, 17.8]] }, desk2: { h: N, nx: 50, in: [[50, 17.8], [27, 17.8]] }, adm: [[14, 4.6], [27, 4.6]] };
} });

/* ---------- Les urgences ---------- */
mod("tri", { name: "Tri", col: "#E58A2E", floor: "tri", build({ L, put, m }) {
  put("desk", 13, 3, 14, 6); put("screen", 20, 5.5, .75, "S"); put("cabinet", 1.4, 1.4, 10, 4); put("chair", 8, 21, "S"); put("chair", 32, 21, "S"); put("scale", 33.5, 2.4); put("poster", 28.5, .9);
  m.places.push({ kind: "tri", sit: [8, 21.4], z: 4.5, h: S, pat: L(S, [20, 38], [8.4, 33], [8.2, 27.6]), ide: L(O, [20, 36], [15.4, 22]) }, { kind: "tri", sit: [32, 21.4], z: 4.5, h: S, pat: L(S, [20, 38], [31.6, 33], [31.8, 27.6]), ide: L(E, [20, 36], [24.6, 22]) });
} });
const urg = (id, name, n0) => mod(id, { w: 80, name, col: "#2FA9A0", floor: "box", build({ put, bay }) { for (const [i, bx] of [13, 39.5, 66].entries()) { put("headwall", bx, 1.6, false); put("monitor", bx - 6.4, 4.4); bay("box", bx, 19.5, { name: "Box " + (n0 + i), mon: [bx - 6.4, 4.4] }); } put("rail", 27.6, 3, 32); put("rail", 54.2, 3, 32); } });
urg("urgA", "Urgences A", 1); urg("urgB", "Urgences B", 4);
mod("dechoc", { w: 60, dw: 18, name: "Déchocage", col: "#F0605F", floor: "crit", build({ put, bay }) { for (const [i, bx] of [15, 44].entries()) { put("headwall", bx, 1.6, true); put("monitor", bx - 6.8, 4.4); put("lamp", bx + 8.5, 5); put("ventil", bx - 11, 12.5); bay("sauv", bx, 19.5, { gap: 9, dc: 4.6, dw: 19, name: "Déchocage " + (i + 1), mon: [bx - 6.8, 4.4] }); } put("crash", 28, 2.2, 5, 7.4); } });

/* ---------- Le plateau technique ---------- */
mod("radio", { name: "Radio", col: "#8A6FD1", floor: "radio", door: 14.6, build({ L, roll, put, m }) {
  put("xray", 24, 8); put("viewbox", 3, .9); put("desk", 2, 6, 9, 5); put("screen", 6.5, 8.3, .75, "S");
  m.places.push({ kind: "radio", bed: [27, 20], z: 7.9, h: S, side: roll(S, 16.6, [16.6, 20]), foot: L(N, [20, 37], [26, 36.5]), pat: L(E, [18, 37], [20, 27]), op: L(N, [9, 36], [6.5, 15.6]) });
} });
const tunnel = (id, name, prop) => mod(id, { name, col: "#8A6FD1", floor: "scan", door: 28, build({ L, roll, put, m }) {
  put(prop, 2.4, 3); put("desk", 25, 1.6, 12, 5); put("screen", 29, 3.8, .75, "S"); put("screen", 34, 3.8, .75, "S");
  m.places.push({ kind: id, bed: [23.4, 14], tube: 13.4, z: 8, h: E, side: roll(E, 28, [28, 27.4], [21.5, 27.4]), foot: L(N, [30, 36], [36.6, 24]), pat: L(N, [30, 36], [24, 21]), op: L(N, [36.6, 36], [36.8, 15], [35.4, 9.7]) });
} });
tunnel("scan", "Scanner", "ct"); tunnel("irm", "IRM", "mri");
mod("labo", { name: "Laboratoire", col: "#8A6FD1", floor: "lab", build({ L, put, m }) { put("bench2", 2, 1.4, 34, 6); put("analyser", 4, 2.2); put("analyser", 17, 2.2); put("micro", 32, 4.4); put("desk", 3, 22, 14, 6); put("screen", 10, 24.6, .75, "S"); put("fridge", 31, 14.5); m.spots = { bench: L(N, [20, 30], [21, 12]), desk: L(N, [21, 33], [10, 32.6]) }; } });
mod("bloc", { w: 60, dw: 18, name: "Bloc opératoire", col: "#2B8F8A", floor: "bloc", door: 32, build({ put, bay }) { for (const [i, bx] of [12, 40].entries()) { put("optable", bx, 19.5); put("oplight", bx - 6.4, 6); put("anest", bx - 1, 3.4); put("monitor", bx + 6.6, 4.2); bay("bloc", bx, 19.5, { name: "Bloc " + (i + 1), z: 8.6, fixed: true, gap: 12, dc: 8, dw: 16, mon: [bx + 6.6, 4.2] }); } put("shelf", 23.6, 1.4, 8, 3.4); } });
mod("reveil", { name: "Salle de réveil", col: "#2B8F8A", floor: "uhcd", build({ put, bed }) { for (const [i, bx] of [8, 27.5].entries()) { bed("reveil", bx, { gap: 8.2, dc: 4.9, name: "Réveil " + (i + 1), mon: [bx + 7.4, 4.4] }); put("monitor", bx + 7.4, 4.4); } } });

/* ---------- Les étages : trois lits, ou deux ---------- */
const ward = (id, name, col, floor, w, beds, extra) => mod(id, { w, name, col, floor, build(k) { beds.forEach((bx, i) => k.bed("lit", bx, { ward: id, name: `${name}, lit ${i + 1}`, mon: extra?.mon ? [bx + 7.2, 4.4] : null })); if (extra?.mon) beds.forEach((bx) => k.put("monitor", bx + 7.2, 4.4)); extra?.more?.(k, beds); } });
ward("rea", "Réanimation", "#D64C6B", "crit", 60, [9.5, 28.5, 47], { mon: 1, more: ({ put }, b) => b.forEach((bx) => put("ventil", bx - 7.6, 5)) });
ward("cardio", "Cardiologie", "#D64C6B", "cardio", 60, [9, 28, 47], { mon: 1 });
ward("chir", "Chirurgie", "#5B7FD6", "uhcd", 60, [9, 28, 47], { more: ({ put }, b) => b.forEach((bx) => put("night", bx + 6, 4)) });
ward("med", "Médecine", "#5B7FD6", "uhcd", 60, [9, 28, 47], { more: ({ put }, b) => b.forEach((bx) => put("night", bx + 6, 4)) });
ward("geria", "Gériatrie", "#9C7A4B", "geria", 40, [9, 28], { more: ({ put }) => { put("night", 15, 4); put("night", 34, 4); } });
ward("pedia", "Pédiatrie", "#F2A33A", "pedia", 60, [9, 26], { more: ({ put }) => { put("night", 15, 4); put("kids", 47, 16); put("toys", 40, 2); } });
ward("mater", "Maternité", "#E77FA3", "mater", 60, [9, 28, 47], { more: ({ put }, b) => b.forEach((bx) => put("crib", bx + 9.6, 8)) });
ward("psy", "Psychiatrie", "#7C9A3C", "psy", 40, [9], { more: ({ put }) => { put("sofa", 28, 8); put("poster", 26, .9); put("roundtable", 28, 21, 3.6); } });

/* ---------- Le jour : on vient, on repart ---------- */
const chairs = (id, name, col, machine) => mod(id, { name, col, floor: "jour", build({ L, put, m }) {
  for (const [i, x] of [10, 29].entries()) { put("recliner", x, 14); put(machine, x + 7, 8); m.places.push({ kind: id, name: `${name}, fauteuil ${i + 1}`, sit: [x, 15], rec: true, z: 5.4, h: S, pat: L(S, [20, 38], [x, 33], [x, 26]), ide: L(E, [20, 37], [x - 6.4, 31], [x - 6.2, 14]) }); }
} });
chairs("dialyse", "Dialyse", "#2C8FCB", "dialyzer"); chairs("onco", "Oncologie", "#B06BC4", "drippole");
mod("consult", { name: "Consultation", col: "#3A9E6E", floor: "cc", door: 26, build({ L, put, m }) {
  put("couch", 2, 14, 19, 7); put("desk", 24, 3, 14, 6); put("screen", 32, 5.3, .75, "S"); put("cabinet", 2, 1.4, 10, 4); put("poster", 15, .9);
  m.places.push({ kind: "consult", name: "Consultation", sit: [11.5, 20.4], z: 5.6, h: S, pat: L(S, [22, 37], [11.6, 33], [11.5, 26.6]), doc: L(O, [24, 34], [18.6, 25.4]) });
} });
mod("kine", { name: "Rééducation", col: "#3A9E6E", floor: "cc", build({ L, put, m }) {
  put("bars", 9, 6); put("mat", 24, 5); put("ballBig", 34, 27); put("rack", 31, 1);
  m.places.push({ kind: "kine", name: "Rééducation", sit: [28, 13], z: 4.6, h: S, chair: L(S, [20, 38], [20.6, 33], [20.6, 21]), pat: L(S, [20, 38], [22, 34], [28, 24]) }); m.spots = { bars: L(N, [20, 36], [9, 33]), end: L(N, [20, 36], [9, 33], [9, 9]), coach: L(E, [20, 36], [21.4, 12]) };
} });

/* ---------- Ce qui fait tourner la maison ---------- */
mod("poste", { name: "Poste de soins", col: "#2C8FCB", floor: "poste", build({ L, put, m }) {
  put("desk", 4, 9, 32, 6); for (const x of [9, 20, 31]) put("screen", x, 11.4, .75, "N"); put("board", 20, 1.6);
  m.spots = { home: [[9, 5.6], [20, 5.6], [31, 5.6]].map(([x, y]) => L(S, [20, 34], [38, 30], [38, 5.6], [x, y])).concat([[7, 21.4], [15, 21.4], [25, 21.4], [33, 21.4]].map(([x, y]) => L(N, [20, 34], [x, 30], [x, y]))) };
} });
mod("pharma", { name: "Pharmacie", col: "#7C9A3C", floor: "lab", build({ L, put, m }) { put("counter", 4, 21, 32, 5); put("shelf", 2, 1.4, 11, 3.6); put("shelf", 14.5, 1.4, 11, 3.6); put("shelf", 27, 1.4, 11, 3.6); put("screen", 28, 23, 1.05, "N"); m.spots = { pick: [L(N, [20, 34], [13, 31.4]), L(N, [20, 34], [22, 31.4])], in: L(S, [38.2, 34], [38.2, 14], [20, 14]), shelf: [[8, 9.6], [20, 9.6], [31, 9.6]] }; } });
mod("pause", { name: "Salle de pause", col: "#7C9A3C", floor: "pause", build({ L, put, m }) { put("cabinet", 2, 1.4, 12, 4.4, "coffee"); put("roundtable", 13, 20, 5.4); put("sofa", 31, 8); put("fridge", 16.5, 1.2); m.spots = { seats: [[13, 11.8, S], [4.8, 20, E], [21.4, 20, O]].map(([x, y, h]) => L(h, [20, 33], ...(x < 6 ? [[4.8, 30]] : x < 15 ? [[23, 27], [23, 12]] : []), [x, y])) }; } });
mod("logis", { w: 60, name: "Brancards", col: "#5D6E82", floor: "linge", open: true, build({ from, roll, put, m }) {
  for (const [i, bx] of [6.5, 15.5, 24.5, 33.5].entries()) { put("bayslot", bx, 19.5); m.places.push({ kind: "dock", name: "Brancards", bed: [bx, 19.5], h: S, cart: roll(S, bx, [bx, 19.5]) }); } put("shelf", 3, 1.2, 34, 3.4); put("cabinet", 42, 1.4, 12, 4.4, "coffee"); put("sofa", 50, 15);
  m.spots = { home: [[44, 25, E], [51, 25.5, O], [57, 24, O], [45, 34, E], [54, 34, O]].map(([x, y, h]) => from(49, h, [49, 36], [x, y])) };
} });
/* ---------- Ce qui complète un étage, selon la place qui reste ---------- */
mod("patio", { w: 60, name: "Patio", col: "#4E9F5B", floor: "patio", build({ L, put, m }) { put("benchOut", 9, 20); put("benchOut", 50, 18); m.trees = [["treeCherry", 30, 13, .72], ["bush", 17, 5.5, .7], ["bush", 43, 5.5, .7], ["bush", 22, 33, .55]]; m.spots = { flaner: [L(E, [30, 36], [14.5, 22]), L(O, [30, 36], [44, 22]), L(N, [30, 36], [37, 29])] }; } });
mod("familles", { name: "Salon des familles", col: "#9C7A4B", floor: "geria", build({ L, put, m }) { put("sofa", 9, 8); put("roundtable", 26, 18, 4.6); put("armchair", 34.5, 7); put("poster", 20, .9); m.spots = { seats: [L(E, [20, 34], [19.4, 19]), L(O, [20, 34], [32.8, 19]), L(S, [20, 34], [9, 15])] }; } });
mod("reserve", { name: "Réserve", col: "#5D6E82", floor: "linge", build({ put }) { put("shelf", 2, 1.4, 11, 3.6); put("shelf", 14.5, 1.4, 11, 3.6); put("shelf", 27, 1.4, 11, 3.6); put("shelf", 1.4, 9, 3.6, 24, 1.5); put("linen", 27, 14); put("linen", 27, 23); } });
export const ALL = Object.keys(MODULES);
