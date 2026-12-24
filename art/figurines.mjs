// Les scènes de la page, dessinées par art/figurines.html. Une unité vaut 10 cm.
//   genre : marche  il traverse un bord, de gauche à droite (habiller.js retourne l'image pour l'autre sens)
//           bord    assis au bord d'un cadre, les jambes dans le vide ; l'origine est l'arête
//           bout    assis au bout d'un titre, les jambes après la dernière lettre
//           pose    debout ou assis par terre sur un bord, tous les pieds sur la même ligne
//           ilot    une maquette sur son socle, dans la marge
//           suite   le marcheur qui est la même personne : il arrive, s'installe, repart
//           decor     une plante immobile, au bout d'un sol
//           jardinet  un coin de verdure sur son socle, dans la marge
// Sauf la marche, le mouvement va puis revient en douceur (T secondes l'aller) : deux fois moins d'images, et aucun saut.
const { PI, sin, cos, abs, SQRT1_2: Q, max, min } = Math;
const DR = -PI / 4, GA = 3 * PI / 4, FACE = PI / 4, DF = -.25, GF = PI / 2 + .25;      // droite, gauche, face, trois quarts
/** d le long du bord, vers la droite ; p vers nous. */
const en = (d, p = 0) => [(d + p) * Q, (p - d) * Q], a = (d, p = 0) => { const [x, y] = en(d, p); return { x, y }; };
const marcheur = (g, plus = {}) => ({ genre: "marche", marche: 1, n: 16, gens: [{ h: DR, gaze: .55, ...g }], ...plus });
const assis = (g, plus = {}) => ({ genre: "bord", T: 1.6, n: 13, gens: [].concat(g).map((q) => ({ seatZ: 6.5, z: -6.5, h: .32, ...q, ...a(q.d || 0, -1.7) })), ...plus });
const bout = (g, plus = {}) => ({ genre: "bout", T: 1.6, n: 13, gens: [{ seatZ: 6.5, z: -5.2, h: DR + .12, gaze: .5, ...a(-1.6), ...g }], ...plus });
const pose = (gens, plus = {}) => ({ genre: "pose", T: 1.6, n: 13, gens: gens.map((q) => ({ h: FACE, ...q, ...a(q.d || 0, q.p || 0) })), ...plus });
const SOL = "#DCE8F0", HERBE = "#CFE9BC";
/** Un socle à angles droits, w le long de x, l le long de y. */
const socle = (w, l = w, hex = SOL) => ({ m: "slab", z: -.05, h: PI / 2, sx: w / 10, sy: l / 10, sz: .13, hex, ombre: false, os: [[0, PI]] })      // retourné : le dessous de la plaque prend la couleur;
const ilot = (w, l, gens, objets = [], plus = {}) => ({ genre: "ilot", T: 1.6, n: 9, w: 230, h: 210, ox: 110, oy: 140, gens, objets: [socle(w, l, plus.sol), ...objets], ...plus });
const decor = (objets, plus = {}) => ({ genre: "decor", fixe: 1, w: 300, h: 270, ox: 130, oy: 230, objets, fin: [4, 24], ...plus });
/** Un coin de verdure sur son socle, immobile. */
const jardinet = (w, l, objets, plantes = [], sol = HERBE) => ({ genre: "jardinet", fixe: 1, w: 300, h: 290, ox: 150, oy: 230, objets: [socle(w, l, sol), ...objets], plantes });
const vert = (m, c0, c1, c2, q = {}) => ({ m, c0, c1, c2, x: 0, y: 0, h: PI / 4, ombre: false, ...q });
const tabouret = (x, y) => ({ m: "stool", x, y, sz: .92 });
/** Un soignant à gauche, son patient sur un tabouret à droite, tous deux tournés de trois quarts vers nous. */
const soin = (qui, patient, plus) => ilot(20, 20, [{ h: DR + .3, ...qui, ...a(qui.d ?? -3.9, 0) }, { seatZ: 4.6, toward: 1, h: GF - .15, ...patient, ...a(3.9, .8) }], [tabouret(...en(3.9, .8))], plus);
const pied = (x, y) => [{ m: "slab", x, y, sx: .045, sy: .045, sz: 1.75, hex: "#C3CFDA" }, ...[0, PI / 2].map((h) => ({ m: "slab", x, y, z: .25, h: h + .4, sx: .34, sy: .06, sz: .05, hex: "#8FA0B1" })), { m: "slab", x, y, z: 17, h: FACE, sx: .24, sy: .04, sz: .04, hex: "#C3CFDA" }, { m: "slab", ...((q) => ({ x: x + q[0], y: y + q[1] }))(en(.9, .1)), z: 13.6, h: FACE, sx: .17, sy: .07, sz: .3, hex: "#BFE9F7" }];
const ball = (x, y, z, hex, s = .3) => ({ m: "dot", x, y, z, sx: s, hex, trait: 1 });

export const SCENES = {
  /* ---------- Ils passent ---------- */
  medecin: marcheur({ graine: 14, qui: { role: "doc", f: true }, pose: "walk", v: 14, add: ["tablet"], held: "one" }),
  infirmier: marcheur({ graine: 23, qui: { role: "ide" }, pose: "walk", v: 11, held: "tray" }, { objets: [{ m: "linge", ...a(3.4), z: 7.2, h: DR + PI / 2 }] }),
  fleurs: marcheur({ graine: 31, qui: { age: 34 }, pose: "walk", v: 11, add: ["bouquet"], held: "one" }),
  enfant: marcheur({ graine: 7, qui: { age: 7, f: true }, pose: "court", v: 22, sans: /casqueAudio/ }),
  avion: marcheur({ graine: 12, qui: { age: 6 }, pose: "avion", v: 17 }),
  canne: marcheur({ graine: 41, qui: { age: 82 }, pose: "canne", v: 7, add: ["cane"] }),
  perfusion: marcheur({ graine: 19, qui: { age: 45 }, pose: "petit", v: 7, gown: true, add: ["bracelet"], grip: [null, [...en(3.4, .4), 9.4]] }, { objets: pied(...en(3.4, .4)) }),
  bequilles: marcheur({ graine: 26, qui: { age: 24, f: true }, pose: "crutch", v: 9, add: ["castLeg", "crutches"] }),
  deambulateur: marcheur({ graine: 52, qui: { age: 84, f: true }, pose: "roule", v: 6, grip: [[...en(2.5, -2.3), 8.1], [...en(2.5, 2.3), 8.1]] }, { objets: [{ m: "rollator", ...a(4.7), h: DR }] }),
  brancard: marcheur({ graine: 17, qui: { role: "br" }, pose: "push", v: 11, ...a(-13) }, { w: 280, ox: 130, n: 12, gens2: [{ graine: 33, qui: { age: 40, f: true }, pose: "lie", back: .4, gown: true, add: ["blanket"], h: DR, ...a(0) }], objets: [{ m: "stretcher", h: DR, os: [[1, .4 * .62]] }] }),
  fauteuil: marcheur({ graine: 45, qui: { role: "as", f: true }, pose: "push", v: 10, ...a(-7.1) }, { w: 190, ox: 90, n: 13, gens2: [{ graine: 61, qui: { age: 78 }, pose: "ride", seatZ: 4.7, h: DR, gaze: .5, ...a(.6) }], anime: (t, T, g, S) => [{ m: "wheelchair", h: DR, os: [[1, -S.pas * t / T / 2.9]] }] }),
  mainmain: marcheur({ graine: 38, qui: { age: 36, f: true }, pose: "walk", v: 9.5, grip: [null, [...en(-3.2, .9), 5.6]] }, { gens2: [{ graine: 22, qui: { age: 6 }, pose: "walk", v: 9.5, h: DR, gaze: .5, ...a(-6.2), grip: [[...en(-3.2, .9), 5.6], null] }] }),
  musique: marcheur({ graine: 66, qui: { age: 17 }, forme: {}, pose: "walk", v: 9, add: ["casqueAudio", "phone"], held: "one" }),
  pompier: marcheur({ graine: 29, qui: { role: "sp" }, pose: "walk", v: 14, add: ["kit"], held: "bag" }),
  repas: marcheur({ graine: 72, qui: { role: "ash", f: true }, pose: "push", v: 9, ...a(-6.8) }, { w: 190, ox: 90, objets: [{ m: "repas", h: DR + PI / 2 }] }),
  bebe: marcheur({ graine: 42, qui: { age: 31, f: true }, pose: "porter", v: 9, bebe: 1 }),

  /* ---------- Assis au bord d'un cadre ---------- */
  telephone: assis({ graine: 8, qui: { age: 30, f: true }, pose: "sitPhone", add: ["phone"] }),
  lecture: assis({ graine: 14, qui: { role: "doc", f: true }, pose: "sitRead", add: ["tablet"], h: .5 }, { suite: "medecin" }),
  jambes: assis({ graine: 7, qui: { age: 7, f: true }, pose: "sit", seatZ: 5.2, z: -5.2, h: .6, gaze: .1, sans: /casqueAudio/ }, { suite: "enfant" }),
  sieste: assis({ graine: 41, qui: { age: 82 }, pose: "sitSleep" }, { T: 2.4, suite: "canne" }),
  cafe: assis({ graine: 21, qui: { role: "ide", f: true }, pose: "sitCafe", add: ["cup"], t0: .8 }, { T: 1.6, n: 14 }),
  collegues: assis([{ d: -4, graine: 24, qui: { role: "ide" }, pose: "sitVoisin", toward: 1, h: DF + .5 }, { d: 4, graine: 53, qui: { role: "as", f: true }, pose: "sitVoisin", toward: -1, seed: .8, h: GF - .5 }], { w: 170 }),
  tricot: assis({ graine: 43, qui: { age: 79, f: true }, pose: "sitTricote", add: ["tricot"] }, { T: 1.2, n: 12 }),
  gouter: assis({ graine: 27, qui: { age: 22 }, pose: "sitMange", add: ["snack"], h: .55, t0: .1 }, { T: 1.7 }),
  coucou: assis({ graine: 9, qui: { age: 9 }, pose: "sitSalut", add: ["castLeg"], seatZ: 5.4, z: -5.4, h: .6, sans: /casqueAudio/ }, { T: .7, n: 8 }),
  histoire: assis([{ d: -2.7, graine: 62, qui: { age: 38 }, pose: "sitRead", add: ["paper"], h: DF + .5 }, { d: 3.2, graine: 18, qui: { age: 6, f: true }, pose: "sit", seatZ: 5, z: -5, toward: -1, h: GF - .4, gaze: .4 }], { w: 170 }),

  /* ---------- Assis au bout d'un titre ---------- */
  boutTel: bout({ graine: 66, qui: { age: 17 }, pose: "sitPhone", add: ["casqueAudio", "phone"] }, { suite: "musique" }),
  boutLecture: bout({ graine: 34, qui: { role: "ide", f: true }, pose: "sitRead", add: ["clipboard"] }),
  boutEnfant: bout({ graine: 12, qui: { age: 6 }, pose: "sit", seatZ: 5.2, z: -4.1 }, { suite: "avion" }),
  boutCafe: bout({ graine: 37, qui: { role: "as" }, pose: "sitCafe", add: ["cup"], t0: .8 }, { T: 1.6, n: 14 }),

  /* ---------- Debout sur un bord ---------- */
  pause: pose([{ d: -4, graine: 48, qui: { role: "doc" }, pose: "papote", add: ["cup"], h: DF, held: "sip" }, { d: 4, graine: 25, qui: { role: "ide", f: true }, pose: "papote", seed: .72, h: GF, add: ["cup"], held: "sip" }], { w: 190, T: 1.8, n: 14 }),
  montre: pose([{ graine: 55, qui: { age: 44 }, pose: "montre", add: ["montre"], h: .5, t0: 5.4, sans: /beard|casquette/, peau: "#F2C19B" }], { T: 1.4 }),
  ballon: pose([{ d: -8.5, graine: 6, qui: { age: 8 }, pose: "distribue", h: DR + .2, t0: .15 }, { d: 8.5, graine: 13, qui: { age: 9, f: true }, pose: "wave", h: GA - .2, t0: .2 }], { w: 210, T: .8, n: 13, ligne: 1, anime: (t, T) => { const u = t / T, [x, y] = en(-5.2 + 10.4 * u, .4); return [ball(x, y, 6 + 6 * 4 * u * (1 - u) * .9, "#F4796B")]; } }),
  baudruche: pose([{ graine: 4, qui: { age: 6, f: true }, pose: "raise", h: .4, grip: null }], { T: .7, n: 9, h: 190, anime: (t, T, [g]) => { const m = g.b?.mains; return m ? [{ m: "slab", x: m[3], y: m[4], z: m[5], sx: .012, sy: .012, sz: .55, hex: "#5B6B7D", trait: .2, ombre: false }, { m: "balloon", x: m[3], y: m[4], z: m[5] - 8.2, hex: "#F4796B", sx: 1, sz: 1 }] : []; } }),
  menage: pose([{ graine: 71, qui: { role: "ash" }, pose: "mop", add: ["mop"], h: .5 }], { T: 1.256, n: 13, objets: [{ m: "mopbucket", ...a(-7.5), h: .6 }] }),
  bonjour: pose([{ graine: 56, qui: { role: "ide", f: true }, pose: "wave", h: .5 }], { T: .7, n: 8 }),
  etire: pose([{ graine: 32, qui: { role: "doc" }, pose: "etire", h: .45, t0: .2 }], { T: 1.5, n: 14, h: 150, oy: 116 }),
  photo: pose([{ graine: 67, qui: { age: 26, f: true }, pose: "filme", add: ["phone"], h: .75 }], { T: 2 }),
  bravo: pose([{ d: -5, graine: 39, qui: { role: "ide" }, pose: "applaudit", h: DF }, { d: 4.5, graine: 11, qui: { age: 10 }, pose: "youpi", add: ["castArm"], h: GF - .4 }], { w: 190, T: .48, n: 8 }),
  magie: pose([{ d: -4.6, graine: 59, qui: { role: "doc" }, pose: "magie", h: DF, t0: .2 }, { d: 4.6, graine: 5, qui: { age: 6, f: true }, pose: "applaudit", h: GF, add: ["teddy"].slice(1) }], { w: 190, T: 1.4, n: 13 }),
  doudou: pose([{ graine: 15, qui: { age: 5, f: true }, pose: "idle", add: ["teddy"], held: "one", h: .5, gaze: .2 }], { T: 2, n: 11 }),
  berceuse: pose([{ graine: 42, qui: { age: 31, f: true }, pose: "berce", h: .45, bebe: 1 }], { T: 1.208, n: 12, suite: "bebe" }),

  /* ---------- Dans la marge, sur un socle ---------- */
  auscultation: soin({ graine: 36, qui: { role: "doc" }, pose: "ausculte", sync: 0 }, { graine: 28, qui: { age: 33, f: true }, pose: "sit", reac: "ausculte", sync: 0 }, { T: 2.6, n: 11 }),
  tension: soin({ graine: 54, qui: { role: "ide", f: true }, pose: "care" }, { graine: 64, qui: { age: 70 }, pose: "sitArm", add: ["cuff"], sans: /casqueAudio|serretete/, peau: "#F2C19B" }, { T: 1.3, n: 9 }),
  piqure: soin({ graine: 73, qui: { role: "ide" }, pose: "pique", sync: 0, add: ["syringe"], peau: "#E3A87C" }, { graine: 20, qui: { age: 11 }, pose: "sitArm", reac: "pique", sync: 0 }, { T: 2.3, n: 11 }),
  reflexe: soin({ graine: 40, qui: { role: "doc", f: true }, pose: "reflexe", sync: .2, add: ["marteau"], d: -4.6 }, { graine: 75, qui: { age: 27 }, pose: "sit", reac: "reflexe", sync: .2, seatZ: 5 }, { T: 1.4, n: 11 }),
  attente: ilot(22, 13, [{ graine: 51, qui: { age: 58, f: true }, pose: "sitRead", add: ["paper"], seatZ: 4.5, x: -5.4, y: 0, h: PI / 2 }, { graine: 68, qui: { age: 29 }, pose: "sitWatch", add: ["montre"], seatZ: 4.5, x: 5.4, y: 0, h: PI / 2, t0: 0 }], [{ m: "sieges3", x: 0, y: -.6, h: PI / 2 }], { T: 2, n: 9 }),
  chambre: ilot(20, 27, [{ graine: 57, qui: { age: 35, f: true }, pose: "lieRead", back: .9, gown: true, add: ["paper", "blanket"], h: PI / 2, x: 2, y: 0 }, { graine: 74, qui: { role: "doc" }, pose: "write", add: ["clipboard"], x: -6, y: -1, h: .35 }], [{ m: "stretcher", x: 2, y: 0, h: PI / 2, os: [[1, .9 * .62]] }], { T: 2 }),
  roulettes: ilot(17, 17, [{ graine: 69, qui: { age: 30 }, pose: "ride", seatZ: 4.7, ...a(-2.2, 1), h: PI / 2 - .5, t0: 1 }], [{ m: "wheelchair", ...a(-2.2, .4), h: PI / 2 - .5 }, { m: "plant", ...a(6.6, -1) }], { T: 2 }),
  jardin: ilot(22, 15, [{ graine: 77, qui: { age: 76 }, pose: "sitSoupir", seatZ: 4.6, x: 1.4, y: .4, h: PI / 2 }], [], { sol: HERBE, T: 1.9, plantes: [vert("banc", "#E9C38C", "#3E5C8A", "#FFFFFF", { x: 2, y: 0, h: 0 }), vert("hortensia", "#63B073", "#FFFFFF", "#E88BB4", { x: -7.4, y: -1.5 })] }),
  recre: ilot(20, 20, [{ graine: 49, qui: { age: 7 }, pose: "play", ...a(-6.3), h: DF + .1, sans: /backpack/ }, { graine: 30, qui: { age: 5, f: true }, pose: "play", seed: .8, ...a(6.3), h: GF - .1, sans: /backpack/ }], [{ m: "slab", ...a(-.4, .6), sx: .22, h: .3, hex: "#F4796B" }, { m: "slab", ...a(1, 3.4), h: .9, sx: .22, hex: "#5BB7E5" }, { m: "slab", ...a(-.3, .5), z: 2.2, h: 1.1, sx: .22, hex: "#FFCB47" }], { sol: HERBE, T: 1.6 }),

  /* ---------- Ce qui pousse, ce qui reste là ---------- */
  plante: decor([{ m: "plant" }]),
  buisson: decor([{ m: "bush" }]),
  oranger: decor([], { plantes: [vert("bacOlivier", "#6BBF7F", "#EDF3F7", "#FFFFFF")] }),
  massif: jardinet(15, 13, [], [vert("rosier", "#5DA868", "#FFFFFF", "#F78FA7", { x: -4, y: -2.5, h: 0 }), vert("hortensia", "#63B073", "#FFFFFF", "#A78BE0", { x: 3.4, y: -1.6 }), vert("lavande", "#9DB89A", "#FFFFFF", "#8E7BD6", { x: -.6, y: 3.6, h: 0 })]),
  ombrage: jardinet(19, 17, [{ m: "treeRound", x: -3, y: -3 }], [vert("banc", "#E9C38C", "#3E5C8A", "#FFFFFF", { x: 1.6, y: 4.2, h: 0 })]),
  verger: jardinet(18, 18, [{ m: "treeCherry", x: -1, y: -1 }, { m: "bush", x: 4, y: 5, sx: .55 }]),
  bouleaux: jardinet(17, 15, [], [vert("bouleau", "#A8D67A", "#F4F1E8", "#FFFFFF", { x: -2.4, y: -2, s: .8 }), vert("graminee", "#B5CF7E", "#FFFFFF", "#F1DDB0", { x: 4.4, y: 2.6, s: .8 })]),
  repos: jardinet(17, 11, [{ m: "plant", x: 6, y: 0 }], [vert("banc", "#E9C38C", "#3E5C8A", "#FFFFFF", { x: -1.6, y: -.4, h: 0 })], SOL),
};
// Ceux qui accompagnent un marcheur vivent dans la même liste ; les départs décalés aussi.
for (const s of Object.values(SCENES)) { if (s.gens2) s.gens.push(...s.gens2); }
