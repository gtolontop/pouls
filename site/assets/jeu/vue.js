// Ce que l'on voit d'une garde. Le moteur (moteur.js) dit où chacun va, ce qu'il fait et depuis quand ; ici on en fait des
// gens : la droite que l'on tient dans les couloirs, la pose, l'objet en main, le brancard que l'on recule, le balai que l'on
// trempe. Rien de ce qui se décide ici ne change la garde : la même partie, revue, se déroule à l'identique.
import { G, setPivots, animate, poser, lacher, newBody, writeBody, writeRigid, writeStick, turnBone } from "../hero/anim.js";
import { rgb, dress, lookOf, SIGNS, MAUX, repart, teinter } from "../hero/cast.js";
import { vitals, live } from "../hero/data.js";
import { floorZ, poserBati, FL, endOf } from "./hopital.js";
import { BRAS } from "./moteur.js";
import { buildPath, locate, headAlong, manoeuvre, poseA, capMarche, allure } from "./chemins.js";

const N = -Math.PI / 2, S_ = Math.PI / 2, E = 0, O = Math.PI, PI = Math.PI, sin = Math.sin, cos = Math.cos, hyp = Math.hypot, min = Math.min, max = Math.max, abs = Math.abs;
const clamp = (v, a, b) => max(a, min(b, v)), ease = (u) => { u = clamp(u, 0, 1); return u * u * (3 - 2 * u); }, wrap = (a) => { while (a > PI) a -= 2 * PI; while (a < -PI) a += 2 * PI; return a; };
const h1 = (n) => { const v = sin(n * 127.1 + 311.7) * 43758.5453; return v - Math.floor(v); }, WHITE = [1, 1, 1];

/* ---------- Ce que l'on dit ---------- */
const DIT = {
  bilan: ["Je vous pique, ça va aller", "Respirez tranquillement", "Je branche le scope", "Un petit garrot…", "Serrez le poing", "Je prends votre tension", "Vous êtes allergique à quelque chose ?", "Gardez le bras bien tendu", "Vous avez mangé ce matin ?", "Je reviens avec les tubes"],
  exam: ["Où avez-vous mal ?", "Depuis quand ?", "Ça fait mal, là ?", "Inspirez…", "Suivez mon doigt", "Vous prenez des médicaments ?", "Serrez mes mains", "C'est arrivé comment ?", "Et quand j'appuie ici ?", "Tirez la langue", "Bougez les orteils", "Toussez, pour voir"],
  syn: ["J'ai vos résultats", "Rien d'inquiétant", "On fait le point ?", "Votre bilan est rassurant", "Je vous explique la suite", "Il vous faudra du repos", "Vous avez quelqu'un à la maison ?", "On va vous garder un peu", "Je vous fais l'ordonnance"],
  soin: ["C'est bientôt fini", "On ne bouge plus", "Et voilà", "Ça va chauffer un peu", "Vous êtes très courageux", "Encore une minute", "Je serre, dites-moi si ça gêne", "Regardez ailleurs, si vous préférez", "Vous garderez ça au sec"],
  bell: ["Vous avez sonné ?", "Je suis là", "Je vous redresse un peu", "Je vous apporte de l'eau", "Une couverture ?", "Je baisse la lumière"], lit: ["Vous voilà dans votre chambre", "La sonnette est là", "Le repas est à dix-neuf heures", "Vos affaires sont dans l'armoire", "Reposez-vous"],
  tri: ["Qu'est-ce qui vous amène ?", "Votre douleur, sur 10 ?", "Ça a commencé quand ?", "Je prends vos constantes", "Vous avez votre carte Vitale ?", "Vous êtes venu seul ?", "On va s'occuper de vous"], consult: ["Alors, ce dos ?", "Racontez-moi", "Et les nuits, ça va ?", "On se revoit dans un mois"],
  plug: ["C'est parti pour la séance", "Installez-vous bien", "Vous avez pris un livre ?"], unplug: ["C'est terminé !", "À jeudi !", "Levez-vous doucement"], spill: ["Attention, ça glisse", "Contournez, s'il vous plaît"], move: ["En route !", "On y va doucement", "Les bras à l'intérieur", "Attention au virage", "Je vous emmène"], back: ["On rentre au box", "C'était rapide, non ?", "Retour à la maison"], clean: ["Je refais le box", "Deux minutes et c'est prêt"],
  arret: ["On masse !", "Chargez !", "Continuez, je prends le relais", "Pas de pouls"], rea: ["Tension ?", "Adrénaline", "On le perd pas", "Voie veineuse posée", "Saturation ?"], nais: ["Poussez !", "Encore un peu !", "Je vois la tête", "Soufflez…"], bloc: ["Bistouri", "Compresse", "Pince", "On referme"], kine: ["On marche un peu ?", "Tenez les barres"],
};
// Ce que dit le mal, quand on attend.
const GEMIT = {
  0: ["J'ai entendu craquer", "Elle a doublé de volume", "Je ne peux plus la poser"], 1: ["Ça saigne encore", "C'est la feuille de boucher…", "Je ne regarde pas"], 2: ["Aïe, mon ventre", "Ça revient par vagues", "C'est en bas à droite"], 3: ["Ça serre…", "Ça me descend dans le bras", "Un poids sur la poitrine"], 4: ["J'ai glissé dans la cuisine", "Où sont mes lunettes ?", "Je suis tombée bêtement"],
  5: ["J'ai froid…", "39,5 ce matin", "J'ai des frissons"], 6: ["Tout tourne", "J'ai vu des étoiles", "Je préfère rester assis"], 7: ["J'ai du mal… à respirer", "Même assis… ça siffle", "Ma pompe ne suffit plus"], 8: ["J'ai pris un coup", "Je ne me rappelle plus tout", "J'ai une bosse énorme"], 9: ["Mon poignet…", "Je suis tombé dessus", "Il a une drôle de forme"], 10: ["C'est insupportable", "Je ne tiens pas en place", "Pire qu'un accouchement"],
  11: ["La lumière me fait mal", "Oh, ma tête", "Moins de bruit, pitié"], 12: ["J'avale du verre", "Je n'ai plus de voix"], 13: ["J'ai trop bu, je crois", "Je vais être malade", "Où est le haricot ?"], 14: ["Mon bras… répond plus", "Les mots… viennent pas"], 16: ["Bloqué net", "Mon dos…", "Je ne peux pas me redresser"], 17: ["L'huile a sauté", "Ça brûle encore", "C'était la casserole"],
  18: ["Ne touchez pas !", "Elle est cassée, c'est sûr", "J'ai mal au moindre pas"], 19: ["Il a grillé le feu", "Et les autres, ça va ?", "J'ai tout vu venir"], 20: ["Toute la famille l'a eu", "Je ne garde rien", "Encore un haut-le-cœur"], 21: ["Je n'arrive pas à me calmer", "J'ai cru mourir", "Ça va passer, hein ?"], 22: ["Je n'ai plus de forces", "Je ne mange plus", "Tout me fatigue"], 23: ["Ça gratte partout", "C'est les crevettes", "J'ai gonflé d'un coup"], 24: ["Les toilettes, vite", "Ça brûle"], 25: ["Mon cœur s'emballe", "Il saute des battements"],
};
const ATTEND = ["Vous savez pour combien de temps ?", "Merci, j'attends", "Il fait chaud, non ?", "J'ai le numéro 42", "Il y a du réseau, ici ?", "Je préviens ma fille", "La machine rend la monnaie ?", "Vous êtes là depuis longtemps ?", "J'aurais dû prendre un livre", "Ma voiture est mal garée", "On m'a dit d'attendre là", "C'est bien ici, les urgences ?"], LONG = ["C'est encore long ?", "On m'a oublié ?", "Il y a quelqu'un ?", "Ça fait un moment…", "Il est passé avant moi, lui", "Je n'ai toujours vu personne", "Je peux au moins boire ?", "Vous ne pouvez pas aller plus vite ?"], PETIT = ["Maman, on rentre quand ?", "J'ai faim", "Même pas mal", "C'est quoi, cette machine ?", "Je veux mon doudou", "Ça pique, une piqûre ?"], SURBRANCARD = ["Je vais où, là ?", "Le plafond défile", "On m'emmène au scanner ?", "Doucement dans les virages"];
const COLERE = ["C'est inadmissible !", "Deux heures que j'attends !", "Je veux voir un médecin !", "On se moque de nous ?", "Appelez-moi le directeur !", "Et lui, pourquoi il passe ?"];
const ADIEU = ["Merci pour tout", "Merci, vraiment", "Bon courage à vous", "Au revoir !", "Je rentre chez moi", "Vous êtes formidables", "Ouf, enfin dehors"], PLATRE = ["Vous me le signez ?", "Six semaines, quand même", "Au moins, il est joli", "Et pour la douche ?"], BEQUILLE = ["Ça se conduit comment ?", "Doucement…", "J'ai le coup de main", "Un, deux… et hop"];
export const VERBE = { tri: "trie", bilan: "installe et prélève", exam: "examine", rea: "réanime", syn: "donne ses résultats à", soin: "soigne", move: "emmène", back: "ramène", bloc: "opère", lit: "installe", bell: "répond à", arret: "réanime", nais: "accouche", plug: "branche", unplug: "débranche", consult: "reçoit", kine: "emmène", clean: "désinfecte", spill: "nettoie le sol" };
/** La même chose, assez court pour l'équipe. */
const BREF = { bilan: "installe", syn: "conseille", clean: "désinfecte", spill: "nettoie" };
export const bref = (T) => `${BREF[T.kind] || VERBE[T.kind]} ${T.p ? T.p.nom : T.place ? T.place.name : "le sol"}`;
export const label = (T) => (T.p ? `${VERBE[T.kind]} ${T.p.nom}` : T.kind === "clean" ? "désinfecte : " + T.place.name : VERBE[T.kind]);

// Ce que fait la main selon la tâche, et où elle en est (de 0 à 1) : [jusqu'à quand, pose, en main].
const GESTES = {
  tri: [[.22, "talk", []], [.5, "exam", ["penlight"]], [.72, "listen", ["tablet"]], [1, "write", ["clipboard"]]],
  bilan: [[.2, "care", []], [.38, "exam", []], [.66, "inject", ["syringe"]], [.84, "drip", []], [1, "write", ["clipboard"]]],
  exam: [[.18, "talk", []], [.42, "exam", ["penlight"]], [.6, "care", []], [.8, "talk", []], [1, "write", ["clipboard"]]],
  syn: [[.3, "read", ["tablet"]], [1, "talk", ["tablet"]]], consult: [[.25, "listen", []], [.6, "exam", ["penlight"]], [.8, "talk", []], [1, "write", ["clipboard"]]],
  lit: [[.4, "care", []], [.65, "drip", []], [1, "talk", []]], bell: [[.35, "listen", []], [.75, "care", []], [1, "talk", []]], plug: [[.25, "talk", []], [.6, "inject", ["syringe"]], [1, "drip", []]], unplug: [[.6, "care", []], [1, "talk", []]],
  nais: [[1, "care", ["gloves"]]], bloc: [[.12, "care", []], [.9, "care", ["scalpel"]], [1, "care", []]],
};
const SOINS = { 0: "wrap", 1: "care", 4: "care", 7: "drip", 8: "care", 9: "wrap", 13: "drip", 16: "inject", 17: "care", 18: "wrap", 22: "drip" };
const LIBRE = { doc: [["type", []], ["read", ["tablet"]], ["drink", ["cup"]], ["phoneCall", ["phone"]], ["write", ["clipboard"]], ["gel", []], ["etire", []]], ide: [["type", []], ["write", ["clipboard"]], ["drink", ["cup"]], ["read", ["tablet"]], ["idle", []], ["gel", []], ["etire", []], ["baille", []]], br: [["idle", []], ["drink", ["cup"]], ["cross", []], ["read", ["phone"]], ["etire", []], ["montre", []]], ash: [["idle", []]] };

export const createVue = (gl) => {
  setPivots(gl.lib); const R = gl.rows, rig = gl.lib.rigs;
  let S = null, H = null, folk = new Map(), carts = new Map(), extra = [], doors = [], vehs = [], called = new Set(), t = 0, dt = 0, now = 0, night = 0, vis = () => true, dims = new Map(), drop = 9, lively = true, ready = false, all = [], dirty = new Set(), desks = [], mons = [], quais = new Map(), saut = true;
  let cadence = .36, LAMPS = [], cars = [], nextCar = 3, walkers = [], nextWalk = 2; const mach = {}; let decor = "";

  /* ---------- Un corps qui suit sa cible ---------- */
  const actor = (key, look, seed, o = {}) => ({ key, look, seed, body: newBody(), act: { ...look, seed, cough: 0, hop: 0 }, x: 0, y: 0, h: S_, ex: 0, ey: 0, sx: 0, sy: 0, ox: 0, oy: 0, lx: 0, ly: 0, al: 0, rate: .36, moved: 0, r: look.kid ? 1.9 : 2.4, ...o });
  const say = (a, text, secs = 2.6, kind = "") => { a.bubble = { text, until: t + secs, kind, a: 0 }; };
  /** Place quelqu'un. Si la cible saute (un ordre l'a arrêté en route), le corps la rejoint en douceur. */
  const place = (a, x, y, h, v = 0) => {
    if (a.tx == null) { a.ex = a.ey = 0; a.h = h; } else { const jx = x - a.tx, jy = y - a.ty, j = hyp(jx, jy); if (j > .8 + v * 2.2 * dt) { if (j > 60) { a.al = 0; a.ex = a.ey = 0; a.h = h; } else { a.ex -= jx; a.ey -= jy; } } }
    a.tx = x; a.ty = y; a.th = h;
  };
  const settle = (a) => {
    const le = hyp(a.ex, a.ey), k = le > 4 ? max(Math.exp(-5.5 * dt), 1 - 26 * dt / le) : Math.exp(-5.5 * dt); a.ex *= k; a.ey *= k;
    // Un pas de côté (vers le chevet, vers le scope) se marche, il ne glisse pas.
    const gx = a.ox - a.lx, gy = a.oy - a.ly, lg = hyp(gx, gy), kl = lg > .01 ? min(1, 7 * dt, 13 * dt / lg) : 1; a.lx += gx * kl; a.ly += gy * kl; a.pas2 = lg > (a.pas2 ? .5 : 1.4); if (a.pas2 && lg > 3) a.th = Math.atan2(gy, gx); const px = a.x, py = a.y; a.x = a.tx + a.ex + a.sx + a.lx; a.y = a.ty + a.ey + a.sy + a.ly;
    // Un cap se prend en douceur : on accélère le tour, on le freine, sans jamais dépasser.
    const w = a.turn || 6.5, r = a.turn ? 17 : 11, vh = a.vh || 0; a.vh = clamp((vh + r * r * wrap(a.th - a.h) * dt) / (1 + 2 * r * dt + r * r * dt * dt), -w, w); a.h = wrap(a.h + a.vh * dt); a.mx = a.x - px; a.my = a.y - py; a.moved = a.seen ? hyp(a.x - px, a.y - py) : 0; if (a.moved > 14) a.moved = 0; a.seen = true;
  };
  const inHall = (x, y) => H.hall(x, y);
  // Chacun garde ses distances : on s'écarte d'un pas pour laisser passer, on se croise par la droite, on contourne un brancard.
  const apart = (list, blocks) => {
    const kd = Math.exp(-2.2 * dt); for (const a of list) { a.sx *= kd; a.sy *= kd; }
    const push = (a, dx, dy, k) => { a.sx += dx * k; a.sy += dy * k; const c = a.give || (inHall(a.tx, a.ty) ? 6.5 : 2.7), l = hyp(a.sx, a.sy); if (l > c) { a.sx *= c / l; a.sy *= c / l; } };
    for (let i = 0; i < list.length; i++) {
      const a = list[i], X = a.tx + a.ex + a.sx, Y = a.ty + a.ey + a.sy;
      for (let j = i + 1; j < list.length; j++) {
        const b = list[j], dx = X - b.tx - b.ex - b.sx, dy = Y - b.ty - b.ey - b.sy, face = !a.fixed && !b.fixed && a.pose === "walk" && b.pose === "walk" && cos(a.th - b.th) < .2, r = (a.r + b.r) * (face ? 2 : 1); if (abs(dx) > r || abs(dy) > r) continue; const d = hyp(dx, dy); if (d >= r) continue;
        if (face) { const w = min(1, 8 * dt) * (r - d) * .6; push(a, -sin(a.th), cos(a.th), w); push(b, -sin(b.th), cos(b.th), w); continue; }
        const w = min(1, 9 * dt) * (r - d), ux = d > .05 ? dx / d : cos(a.seed * 9), uy = d > .05 ? dy / d : sin(a.seed * 9), wa = a.fixed ? 0 : b.fixed ? 1 : .5, wb = b.fixed ? 0 : a.fixed ? 1 : .5; if (wa) push(a, ux, uy, w * wa); if (wb) push(b, -ux, -uy, w * wb);
      }
      if (a.fixed && !a.give) continue;
      for (const c of blocks) { if (c.pusher === a || c.crew?.includes(a)) continue; const ux = cos(c.h), uy = sin(c.h), rx = X - c.x, ry = Y - c.y, f = clamp(rx * ux + ry * uy, -c.L, c.L), qx = rx - ux * f, qy = ry - uy * f, d = hyp(qx, qy), r = c.R + a.r; if (d < r) { const w = min(1, 10 * dt) * (r - d); push(a, d > .1 ? qx / d : -uy, d > .1 ? qy / d : ux, w); } }
    }
  };
  const elan = (m, sec) => allure(clamp((now - m.t0) / (m.t1 - m.t0 || 1e-6), 0, 1), min(.4, sec * cadence / max(.01, m.t1 - m.t0)));
  const follow = (a, q, lane) => { const m = q.mv; m.path ??= buildPath(H, m, lane, 6.5); // Un brancard barre la route : on le laisse passer, puis on rattrape son retard.
    const s0 = m.path.len * elan(m, .4); if (a.mvt !== m) { a.mvt = m; a.lag = 0; } let gene = false; if (!saut && !a.s?.pushing) for (const c of carts.values()) { if (c.wheel || c.v < 1 || c.pusher === a || c.x == null || hyp(c.x - a.x, c.y - a.y) > 26) continue; for (const e of [3, 7]) { const q = locate(m.path, s0 - a.lag + e), dx = q[0] - c.x, dy = q[1] - c.y, f = dx * cos(c.h) + dy * sin(c.h), g = dx * sin(c.h) - dy * cos(c.h); if (f > -12 && f < 16 && abs(g) < 6.2) gene = true; } }
    const vm = m.path.len / max(.05, m.t1 - m.t0) * cadence; if (a.adieu > 0 && s0 < 60) { a.arret ??= min(s0, 1.5); a.lag = max(a.lag, s0 - a.arret); } else a.lag = gene ? min(26, a.lag + vm * dt) : max(0, a.lag - (a.lag > 14 ? 17 : 10) * dt); const s = max(0, s0 - a.lag), z = locate(m.path, s); place(a, z[0], z[1], z[2] || z[3] ? capMarche(m.path, s) : a.th ?? m.to.h, m.path.len / max(.05, m.t1 - m.t0) * a.rate); };
  const stand = (a, loc, v = 0) => { const [x, y] = endOf(loc); place(a, x, y, loc.h, v); };
  /* ---------- Le corps du patient, sous les mains de qui le soigne ----------
     Un point sur lui : v vers la tête depuis le bassin, l vers sa gauche, z au-dessus du matelas (ou de l'assise). */
  const surLui = (w, v, l, z, o) => {
    const s = w.look.scale, ux = cos(w.h), uy = sin(w.h); v *= s; l *= s; z *= s;
    if (w.lying) { const b = (w.dos ?? .5) * .62, d = max(0, v - .7 * s); v = v - d + d * cos(b) - z * sin(b) * (d > 0 ? 1 : 0); o[0] = w.x - ux * v + uy * l; o[1] = w.y - uy * v - ux * l; o[2] = floorZ(w.x, w.y) + w.bedZ + z + d * sin(b); }
    else { o[0] = w.x + ux * z + uy * l; o[1] = w.y + uy * z - ux * l; o[2] = floorZ(w.x, w.y) + w.seatZ + .95 * s + v; } return o;
  };
  // Où vont les deux mains, geste par geste : [à qui la main, v, côté du soignant, z], la gauche puis la droite.
  const OU = [[0, 0, 0], [0, 0, 0]];
  const mains = (a, w, pose, zone) => {
    const L = w.lying, T_ = a.body.t, d = (a.tx + a.lx - w.x) * sin(w.h) - (a.ty + a.ly - w.y) * cos(w.h) > 0 ? 1 : -1, u = T_ * 2.4; let A, B;
    if (pose === "inject") { const k = ease((T_ % 4) / 1.2) * (1 - ease((T_ % 4 - 3) / .6)); A = L ? [d > 0 ? .4 : 1.8, 2.45, 2.2] : [1.2, 1.9, 2.0]; B = L ? [d > 0 ? 1.7 : .5, 2.25, 3.3 - .8 * k] : [1.9, 1.95, 2.5 - .5 * k]; }
    else if (pose === "exam") { const k = Math.floor(T_ / 1.5) % 3, f = ease((T_ / 1.5 % 1 - .7) / .3), q = (n) => (n % 3 - 1), m = q(k) + (q(k + 1) - q(k)) * f; A = L ? [.9, 1.5, 2.4] : [2.2, 1.9, .7]; B = L ? [2.5 + .5 * m, .35 - .5 * m, 3.0] : [2.6 + .5 * m, .5, 1.75]; }
    else if (pose === "cpr") { const k = .28 * sin((T_ + a.seed * 10) * 11.5); A = [2.3, .25, 3.15 - k]; B = [2.55, .05, 3.35 - k]; }
    else if (zone === "jambe") { const q = 2 * T_ * 2.5; A = L ? [-3.3 + .15 * sin(q), .95 + .75 * cos(q), 1.5 + .75 * sin(q)] : [-1, .8, 2.6]; B = L ? [-3.7 + .15 * sin(q), .95 - .75 * cos(q), 1.5 - .75 * sin(q)] : [-1, .8, 3]; }
    else if (zone === "bras") { const q = 2 * T_ * 2.5; A = L ? [.7, 2.4 + .55 * cos(q), 2.1 + .55 * sin(q)] : [1.1, 1.9, 2]; B = L ? [1.0, 2.4 - .55 * cos(q), 2.1 - .55 * sin(q)] : [1.4, 1.9, 2]; }
    else { A = L ? [1.7 + .25 * sin(u), 1.1 + .15 * cos(u), 2.85] : [2.0 + .2 * sin(u), 1.6, 1.5]; B = L ? [.5 + .25 * sin(u + 2), 1.0 + .15 * cos(u + 2), 2.8] : [1.2 + .2 * sin(u + 2), 1.75, 1.7]; }
    if (zone === "ventre") { A[0] -= 1.7; B[0] -= 1.7; }
    // La main la plus proche de la tête : la gauche ou la droite, selon le côté du lit où l'on se tient ; on ne croise pas les bras.
    if (L && d < 0 && pose !== "inject" && pose !== "exam" && A[0] < B[0]) { const q = A; A = B; B = q; } else if (L && d > 0 && A[0] > B[0] && pose !== "inject" && pose !== "exam") { const q = A; A = B; B = q; }
    prendre(a, surLui(w, A[0], A[1] * d, A[2], OU[0]), surLui(w, B[0], B[1] * d, B[2], OU[1]));
  };
  /** Pose les deux mains sur deux points du monde ; d'un geste à l'autre, elles y vont sans sauter. */
  const prendre = (a, p, q) => { const m = (a.mains ??= [[...p], [...q]]), k = a.tenait ? min(1, 11 * dt) : 1; for (let i = 0; i < 3; i++) { m[0][i] += (p[i] - m[0][i]) * k; m[1][i] += (q[i] - m[1][i]) * k; } a.prise = true; };
  // À quelle distance on se tient de l'axe : contre le bord, pas dedans.
  const BORD = { reveil: 5.9, lit: 5.9, bloc: 4.9 }, ZONE = { 0: "jambe", 9: "bras", 18: "jambe" };
  const auChevet = (a, s, T, w, pose) => {
    const p = T.p, ux = cos(w.h), uy = sin(w.h), zone = T.kind === "soin" ? ZONE[p.info.motif] : null, d = (a.tx - w.x) * uy - (a.ty - w.y) * ux > 0 ? 1 : -1; if (hyp(a.tx - w.tx, a.ty - w.ty) > 14) return;
    if (pose === "drip") { const m = (p.bed || p.place)?.mon; if (m && abs(m[0] - a.tx) < 6) { a.ox = m[0] - a.tx; a.oy = m[1] + 5 - a.ty; a.th = N; a.face = null; const z = floorZ(m[0], m[1]) + 11.7 + .3 * sin(t * 3); if (!a.pas2) prendre(a, [m[0] - 1.7, m[1] + 1, z], [m[0] + 1.5 + .4 * sin(t * 5), m[1] + 1, z + .9 * sin(t * 2.1)]); a.pose = "care"; return; } a.pose = pose = "care"; }
    if (w.lying) { const v = (zone === "jambe" ? -3.6 : pose === "cpr" ? 1.9 : T.mate ? (s.role === "ide" ? -2.1 : 1) : .3) * w.look.scale, b = pose === "cpr" ? -.5 : 0, D = (BORD[p.bed?.kind] || 5.2) + b; a.ox = (uy * d) * D - ux * v + w.x - a.tx; a.oy = (-ux * d) * D - uy * v + w.y - a.ty; }
    else { const dx = a.tx - w.tx, dy = a.ty - w.ty, l = hyp(dx, dy) || 1, D = p.place?.kind === "consult" ? 6.3 : 5; if (l > D) { a.ox = dx / l * (D - l); a.oy = dy / l * (D - l); } }
    if (!a.pas2) { const o = surLui(w, zone === "jambe" ? -3.4 : 1.6, 0, 0, OU[0]); a.th = Math.atan2(o[1] - a.y, o[0] - a.x); if (/^(care|inject|exam|cpr|wrap)$/.test(pose)) { if (pose === "wrap") a.pose = "care"; mains(a, w, pose, T.mate && s.role === "ide" && pose === "care" ? "ventre" : zone); } }
  };
  const faceTo = (a, x, y) => { a.th = Math.atan2(y - a.ty, x - a.tx); };
  const pick = (a, n, d, l) => l[Math.floor(h1(Math.floor(t / d + a.seed * 7) + a.seed * 3 + n) * l.length)];

  // Deux collègues du même métier ne se ressemblent pas : la peau, les cheveux et la coupe diffèrent, au moins pour deux des trois.
  const visages = new Map(), visage = (s) => {
    let L, best = -1, B; const sig = (l) => [l.pal[0], l.pal[1], l.wear.find((w) => /^(hair|veil)/.test(w)) + l.wear.includes("beard")].map(String);
    for (let j = 0; j < 14; j++) { L = lookOf(s.seed + j * 5.31, { role: s.role, f: s.f, age: 34 }); const q = sig(L); let m = 3; for (const [z, l] of visages) if (z.role === s.role && z !== s) m = min(m, sig(l).filter((v, i) => v !== q[i]).length); if (m > best) { best = m; B = L; } if (m > 1) break; }
    visages.set(s, B); return B;
  };

  // Les deux poignées d'un brancard (aux pieds) ou d'un fauteuil (derrière), pour la main gauche puis la droite de qui pousse.
  const barre = (C, fauteuil) => { const ux = cos(C.h), uy = sin(C.h), f = fauteuil ? -3.5 : 10.3, l = fauteuil ? 2.5 : -1.5, z = floorZ(C.x, C.y) + (fauteuil ? 9.5 : C.pro ? 8.5 : 8.7); return [1, -1].map((s) => [C.x + ux * f + uy * l * s, C.y + uy * f - ux * l * s, z]); };

  /* ---------- L'équipe ---------- */
  const staffer = (s, a) => {
    a.fixed = a.back = a.brisk = false; a.give = 0; a.ox = a.oy = 0; a.add = []; a.held = a.grip = a.face = null; a.tenait = a.prise; a.prise = false; a.doing = "disponible"; const T = s.cur, C = s.pushing && carts.get(s.pushing.id);
    if (C) {
      // Un fauteuil se pousse par derrière ; un brancard, par les pieds : on fait face à celui qu'on emmène.
      const g = C.wheel ? -6.4 : BRAS; C.pusher = a; a.roue = null; place(a, C.x + cos(C.h) * g, C.y + sin(C.h) * g, C.wheel ? C.h : C.h + PI, a.push === C ? 120 : 0); a.turn = 14; a.pose = C.v > .5 ? "push" : "pushIdle"; a.back = C.rev; a.fixed = true; a.push = C; a.grip = barre(C, C.wheel); a.doing = T?.p && !T.tail ? (T.kind === "back" ? "ramène " : "emmène ") + T.p.nom : "range un brancard"; if (s.role === "ash") mopping(s, a, T); return;
    }
    a.push = null; a.turn = 0;
    if (s.mv) {
      follow(a, s, s.role === "ash" ? 6.6 : 7.4); a.pose = "walk"; a.brisk = !!T?.hurry;
      if (T) { a.doing = "va : " + label(T); if (s.role === "ide" && ["soin", "bilan", "plug"].includes(T.kind)) { a.held = "tray"; a.add = ["kit"]; } else if (s.role === "doc" && T.kind === "syn") { a.held = "tray"; a.add = ["tablet"]; } } else a.doing = "retourne à son poste";
    } else {
      stand(a, s.at); const p = T?.p, w = p && folk.get(p.id);
      if (T && T.state === "doing") {
        const e = now - T.t1, f = clamp(e / (T.dur || 1), 0, 1); a.fixed = true; a.doing = label(T); let [, pose, add] = GESTES[T.kind]?.find((q) => f <= q[0]) || [1, "idle", []];
        if (T.kind === "soin") { const q = SOINS[p.info.motif] || "care"; pose = f < .12 || f > .85 ? "talk" : q; add = pose === "inject" ? ["syringe"] : pose === "care" ? ["gloves"] : []; }
        if (T.kind === "arret") {
          // On masse, on s'écarte, on choque, et on recommence. Le tracé repart vers la fin.
          const c = (t - (T.vt ??= t)) % 6.5, n = Math.floor((t - T.vt) / 6.5), doc = s.role === "doc"; pose = f > .85 ? "talk" : c > 4.4 && c < 5.5 ? (doc ? "listen" : "type") : doc ? "cpr" : c < 2.2 ? "inject" : "drip"; add = pose === "inject" ? ["syringe"] : ["gloves"]; if (pose === "cpr") p.cpr = t;
          if (f < .85) { if (!doc && c > 4.4 && T.dit !== n) { T.dit = n; say(a, "On s'écarte… choc !", 1.3, "bad"); } if (doc && c > 5 && c < 5.1) p.choc = t; }
        } else if (T.kind === "rea") { const cpr = p.info.motif === 15; pose = s.role === "doc" ? (f > .8 ? "talk" : cpr ? "cpr" : "exam") : Math.floor(e / 2.2) % 2 ? "drip" : "inject"; add = pose === "inject" ? ["syringe"] : pose === "cpr" ? ["gloves"] : []; if (cpr && f < .8) p.cpr = t; }
        if (T.kind === "bloc") add = ["scrubcap", "mask", "gloves", "apron", ...add]; a.pose = pose; a.add = add;
        // Le défibrillateur : elle s'écarte du lit et se tourne vers le chariot.
        if (T.kind === "arret" && pose === "type" && a.kart) { a.ox = a.kart.x - a.tx; a.oy = a.kart.y - 5.4 - a.ty; a.th = S_; }
        else if (s.role === "br") { const q = !T.wheel && quais.get(T.place.side); if (!T.wheel) a.pose = "pushIdle"; if (q && (T.kind === "back" || T.pool)) { a.ox = q[0]; a.oy = q[1]; } }
        else if (w) { a.face = w; auChevet(a, s, T, w, pose); }
      } else if (T) {
        a.pose = "idle"; a.doing = label(T); if (T.state === "wait") { a.doing = "attend un collègue : " + label(T); a.pose = "listen"; if (w) faceTo(a, w.tx, w.ty); } if (T.state === "called") { a.doing = "appelle " + p.nom; a.pose = "read"; a.add = ["tablet"]; }
      } else { const desk = s.role !== "br" && s.role !== "ash" && s.hi < 3 && s.home, q = pick(a, 1, 9, LIBRE[s.role]); a.pose = desk && h1(Math.floor(t / 11) + a.seed) < .6 ? "type" : q[0] === "type" && !desk ? "idle" : q[0]; a.add = a.pose === q[0] ? q[1] : []; }
    }
    if (s.role === "ash") mopping(s, a, T);
    // Le fauteuil roulant : il l'apporte vide ; le moteur ne le connaît qu'au départ du patient.
    if (T?.wheel && T.p.cart && !s.mv) { const l = T.dest.chair || T.dest.pat, o = quais.get(l), [x, y] = endOf(l), h = o ? o[2] : l.h; a.roue = null; a.ox = x + (o ? o[0] : 0) - 6.4 * cos(h) - a.tx; a.oy = y + (o ? o[1] : 0) - 6.4 * sin(h) - a.ty; a.th = h; a.pose = "pushIdle"; }
    else if (T?.wheel && T.state !== "queued" && !T.p.cart) {
      const mv = !!s.mv, l = T.place.chair || T.place.pat, o = quais.get(l), [ex, ey] = endOf(l), h = mv ? a.h : o ? o[2] : l.h, X = ex + (o ? o[0] : 0), Y = ey + (o ? o[1] : 0); if (!mv) { a.ox = X - 6.4 * cos(h) - a.tx; a.oy = Y - 6.4 * sin(h) - a.ty; a.th = h; a.pose = "pushIdle"; a.turn = 5; } else a.pose = "push";
      const q = (a.roue ??= { x: a.x + cos(a.h) * 6.4, y: a.y + sin(a.h) * 6.4, h: a.h, al: 0, wd: 0 }), tx = mv ? a.x + cos(a.h) * 6.4 : X, ty = mv ? a.y + sin(a.h) * 6.4 : Y, u = mv ? 1 : min(1, 6 * dt), px = q.x, py = q.y; q.x += (tx - q.x) * u; q.y += (ty - q.y) * u; q.h = wrap(q.h + wrap(h - q.h) * (mv ? 1 : u)); q.wd += min(3, hyp(q.x - px, q.y - py)); q.al = min(1, q.al + 3 * dt);
    } else a.roue = null;
    // Le chariot d'urgence : poussé en courant, puis garé contre le lit.
    if (T?.kind === "arret" && s.role === "ide") {
      const mv = !!s.mv, tx = mv ? a.x + cos(a.h) * 5.6 : a.tx + 3.4, ty = mv ? a.y + sin(a.h) * 5.6 : a.ty + 5, q = (a.kart ??= { x: tx, y: ty, h: a.h, al: 0 }), u = min(1, (mv ? 16 : 5) * dt); q.x += (tx - q.x) * u; q.y += (ty - q.y) * u; if (hyp(tx - q.x, ty - q.y) > 14) { q.x = tx; q.y = ty; } q.h = wrap(q.h + wrap((mv ? a.h : S_) - q.h) * u); q.al = min(1, q.al + 3 * dt); if (mv) a.pose = "push";
    } else if (a.kart && (a.kart.al -= 2 * dt) <= 0) a.kart = null;
  };

  /* ---------- Le ménage ----------
     Le seau roule devant, le balai dedans, les deux mains sur le manche. Sur place : on trempe, on essore, on frotte ; la tache
     rétrécit à chaque passage et le sol reste luisant derrière. */
  const mopping = (s, a, T) => {
    const X = a.seen ? a.x : a.tx, Y = a.seen ? a.y : a.ty, fx = cos(a.h), fy = sin(a.h), m = a.mop || (a.mop = { x: X + fx * 5, y: Y + fy * 5, f: null, w: 0, st: "" }), doing = T && T.state === "doing" && !s.mv && !a.push;
    m.hide = !!a.push; if (m.hide) { m.st = ""; m.f = null; m.x = X + fx * 5; m.y = Y + fy * 5; return; }
    const clean = T?.kind === "clean", wipe = doing && clean && T.phase !== "mop", scrub = doing && !wipe, parked = clean && T.state === "doing" && m.st === "gare" && !scrub; let tx = X + fx * 5.2, ty = Y + fy * 5.2, foot = null, st = "roule";
    if (doing && m.at !== T.id + (T.phase || "")) { m.at = T.id + (T.phase || ""); const e = 1; m.px = a.tx + (T.spill ? 6.8 * e : 5.6); m.py = a.ty + (T.spill ? -1 : 1.8); m.c = 0; }
    if (wipe || parked) { tx = m.px; ty = m.py; st = "gare"; if (wipe) { const q = T.place, c = q.bed || q.sit, e = now - T.t1; a.pose = "wipe"; a.add = ["rag", "spray", "gloves"]; a.fixed = true; a.oy = 2.9 * [0, 1, 0, -1][max(0, Math.floor(e / 2)) % 4] - 1; a.th = c[0] > a.tx ? E : O; } }
    if (scrub) {
      const [cx, cy] = T.spill ? [T.spill.x, T.spill.y] : [a.tx, a.ty - 6.4], k = (m.c = (m.c || 0) + dt) % 7.5; tx = m.px; ty = m.py; st = "frotte"; a.th = N; a.fixed = true; a.give = 6; tx += a.sx * 1.25; ty += a.sy * 1.25; a.pose = "sweep";
      if (k < 1.5) { const u = k / 1.5; foot = [m.x, m.y, FL + 2 + 3.2 * abs(sin(u * PI * 2))]; a.act.sway = clamp((m.x - X) / 6, -1, 1) * .8; m.wy = 0; }
      else { const q = (k - 1.5) * 2.7, sw = sin(q); foot = [cx + sw * 3.6, cy + 2.6 - 4.6 * (k - 1.5) / 6 + .5 * cos(q * 2), FL + .02]; a.act.sway = sw; m.wy = .35 * cos(q); }
    }
    const K = min(1, (st === "roule" ? 14 : 6) * dt), ox = m.x, oy = m.y; m.x += (tx - m.x) * K; m.y += (ty - m.y) * K; if (hyp(m.x - tx, m.y - ty) > 16) { m.x = tx; m.y = ty; m.f = null; } if (hyp(m.x - ox, m.y - oy) > .05) m.h = Math.atan2(m.y - oy, m.x - ox);
    foot ||= [m.x, m.y, FL + 2.2]; if (!m.f || (st !== "frotte" && hyp(m.f[0] - m.x, m.f[1] - m.y) < 1.6)) m.f = [...foot]; const kk = min(1, 16 * dt); for (let i = 0; i < 3; i++) m.f[i] += (foot[i] - m.f[i]) * kk; m.st = st;
    const bz = floorZ(X, Y); if (st === "gare") { m.top = [m.x - .9, m.y - 1.6, m.f[2] + 13]; return; }
    m.top = [X + fx * 2.3 - fy * .5, Y + fy * 2.3 + fx * .5, bz + 12.2]; const L = hyp(m.top[0] - m.f[0], m.top[1] - m.f[1], m.top[2] - m.f[2]) || 1, up = (m.top[2] - m.f[2]) / L, at = (z) => { const d = clamp((z - m.f[2] + bz) / up, 3, 12.8); return m.f.map((v, i) => v + (m.top[i] - v) / L * d); }; a.grip = [at(8.2), at(11)];
  };

  /* ---------- Passer d'un support à l'autre ----------
     Personne ne traverse un matelas : on vient au bord, on s'assoit, on pivote en levant les jambes, on s'allonge ; et l'inverse pour
     se lever. D'un brancard à un lit, on est glissé, couché. Le support se lit à sa première lettre : L couché, S assis,
     F fauteuil roulant, D debout. Une suite d'étapes [genre, x, y, cap] ; la dernière rejoint la place, même si elle roule. */
  const passe = (a, k, X, Y, h, lit) => {
    const de = a.sup; if (de !== k) { a.sup = k; if (de && a.seen && !saut && a.al > .3 && (k === "D" || hyp(X - a.x, Y - a.y) < 34)) a.pas = etapes(a, de[0], k[0], X, Y, h, lit); else a.pas = null; }
    const P = a.pas; if (!P) return false; if (saut) { a.pas = null; return false; }
    let q = P.l[P.i]; if (P.t === 0) { a.sx = a.sy = a.lx = a.ly = 0; P.x = a.x; P.y = a.y; P.z = a.zc ?? a.bedZ; P.T = q[0] === "va" ? hyp(q[1] - a.x, q[2] - a.y) / 15 : DUREE[q[0]]; }
    P.t += dt; const u = min(1, P.t / (P.T || .01)), e = ease(u); a.ex = a.ey = 0; a.fixed = true; a.r = 0; a.lying = a.sitting = false; a.held = null; let x = q[1], y = q[2]; a.th = q[3];
    if (q[0] === "va") { if (P.T > .12) a.pose = "walk"; else a.pose = "idle"; if (P.T > .2) a.th = Math.atan2(q[2] - P.y, q[1] - P.x); }
    else if (q[0] === "tourne" || q[0] === "debout") a.pose = "idle";
    else if (q[0] === "bord") { a.pose = "sitEdge"; a.sitting = true; a.seatZ = P.lz + .15; a.turn = P.i ? 9 : 2.6; }
    else { x = X; y = Y; a.th = h; a.turn = 2.6; if (k[0] === "L") { a.lying = true; if (q[0] === "glisse") { a.bedZ = P.z + (a.bedZ - P.z) * e + 1.1 * sin(PI * e); } } else a.sitting = true; if (k[0] === "S" || k[0] === "F") a.turn = 7; }
    a.zc = a.bedZ; a.tx = P.x + (x - P.x) * (q[0] === "va" ? u : e); a.ty = P.y + (y - P.y) * (q[0] === "va" ? u : e);
    if (u >= 1) { P.t = 0; if (++P.i >= P.l.length) { a.pas = null; a.zc = null; } } return true;
  };
  const DUREE = { tourne: .26, bord: .5, debout: .42, couche: .8, glisse: 1, assoit: .5, quai: .4 };
  const etapes = (a, de, k, X, Y, h, lit) => {
    const l = [], B = k === "L" ? (de === "F" ? { ...lit, f: 7.2 } : lit) : k === "F" && a.lit ? { ...a.lit, f: 7.2 } : a.lit, P = { l, i: 0, t: 0, lz: a.bedZ }; if (de === "D" && k === "D") return null;
    // Le bord du lit du côté où l'on est (ou là où l'on va) ; o : le cap de qui y est assis, dos au lit.
    const bord = (x, y) => { const ux = cos(B.h), uy = sin(B.h), d = (x - B.x) * uy - (y - B.y) * ux < 0 ? -1 : 1, at = (m) => [B.x + ux * B.f + uy * d * m, B.y + uy * B.f - ux * d * m], o = Math.atan2(-ux * d, uy * d); return { assis: ["bord", ...at(B.hw - 1.6), o], bas: at(B.hw + 2), o }; };
    if (de === "L" && k === "L") { l.push(["glisse"]); return P; }
    if (de === "L") { const q = bord(X ?? a.lit.x + sin(a.lit.h) * 9, Y ?? a.lit.y - cos(a.lit.h) * 9); l.push(q.assis, ["debout", q.bas[0] + (k === "F" ? 2 * cos(B.h) : 0), q.bas[1] + (k === "F" ? 2 * sin(B.h) : 0), q.o]); }
    else if (de !== "D") l.push(["debout", a.x + cos(a.h) * 3.4, a.y + sin(a.h) * 3.4, a.h]);
    if (k === "D") return P;
    if (k === "L") { const q = bord(a.x, a.y); l.push(["va", ...q.bas, q.o], ["tourne", ...q.bas, q.o], q.assis, ["couche"]); return P; }
    const x = X + cos(h) * 4, y = Y + sin(h) * 4; l.push(["va", x, y, h], ["tourne", x, y, h], ["assoit"]); return P;
  };

  /* ---------- Les patients ---------- */
  const ux_ = (a) => cos(a.th ?? a.h), uy_ = (a) => sin(a.th ?? a.h);
  const scanX = (q) => { const p = q.busy, u = p ? clamp((now - p.scanT) / (p.scanM || 1), 0, 1) : 0, k = p ? min(ease(u / .14), ease((1 - u) / .12)) : 0; return q.bed[0] + (q.tube - q.bed[0]) * k * (1 - .16 * (.5 + .5 * sin(u * 40)) * (u > .2 && u < .85 ? 1 : 0)); };
  const patient = (p, a) => {
    const i = p.info, sg = SIGNS[i.motif] || {}, F = p.fl || {}, ok = F.soin || p.done, mx = MAUX[i.motif] || {}, mine = !ok && !p.old && !p.belly && p.baby == null, R = ok && !p.old && (sg.after || p.done) ? (a.sortie ??= repart(i.motif, h1(a.seed * 5.7), a.look)) : null, rude = mine && (i.grav >= 3 || /^(souffle|colique|nausee|ventre|avc|angoisse|coeur|choc|pressee)$/.test(mx.mal)), day = (S.garde.start + now) % 1440, nuit = day > 1290 || day < 420, add = []; a.fixed = a.sol = a.gown = a.cover = a.lying = a.on = a.sitting = a.sleeping = false; a.held = null; a.r = a.look.kid ? 1.9 : 2.4; a.doing = p.doing || a.doing || "";
    if (!p.old) { if (sg.add && !(ok && sg.after)) add.push(...sg.add); if (p.known && sg.iao && !ok) add.push(...sg.iao); if (mine && mx.add) add.push(...mx.add.filter((n) => n !== "haricot" || !p.moving)); if (mine && (p.worse || i.grav > 3)) add.push("sueur", "cernes"); if (R) add.push(...R.add); else if (ok && sg.after) add.push(...sg.after); if (a.look.old && !R && !p.bed && a.seed < .3 && !sg.chair) add.push("cane"); } if (F.bilan && !p.done) add.push("catheter"); if (p.belly) add.push("belly");
    // Un enfant pleure, puis se calme ; les autres souffrent chacun à leur façon.
    const larmes = mine && a.look.kid && i.age < 9 && h1(Math.floor(t / 8) + a.seed * 9) < .5; if (larmes) add.push("larmes"); a.act.mal = !mine ? null : larmes ? "pleure" : mx.mal; a.teint = mine || a.tk ? mx.teint : null; a.tk = clamp((a.tk || 0) + (mine ? .8 : -.12) * dt, 0, 1); if (a.adieu > 0) a.adieu -= dt; else a.arret = null;
    const acts = p.acts?.state === "doing" ? p.acts : null, by = acts?.by && folk.get("s" + acts.by.id); a.add = add; a.turn = 0;
    // Le moteur le fait passer d'un support à l'autre en un instant ; on commence donc un peu avant, dès que tout le monde est en place.
    let bed = p.bed, c = p.cart, lie = p.lie, C, k, X, Y, H_, lit = null; const T = acts, perdu = /cherche la sortie|retourne dans sa chambre/.test(p.doing || "") && !p.bed;
    // Il est tombé : on le trouve par terre, au pied de son lit.
    if (bed && /^est tombé/.test(p.doing || "")) { a.fixed = a.lying = a.on = true; a.r = 0; a.bedZ = .5; a.gown = a.sol = true; a.pose = "lieHurt"; a.act.mal = "dos"; a.drip = false; X = bed.bed[0]; Y = bed.bed[1] + 19; if (!passe(a, "Lsol", X, Y, 0, a.lit)) place(a, X, Y, 0, 120); return; }
    // La colère : debout devant sa chaise, et tout le hall l'entend.
    if (p.col && p.sit && !p.mv) { a.act.mal = null; if (passe(a, "D")) return; place(a, p.sit.pos[0], p.sit.pos[1] + 6.4, S_, 20); a.fixed = true; a.pose = acts ? "talk" : "angry"; if (acts && by) faceTo(a, by.tx, by.ty); if (!acts && !(a.bubble?.until > t) && h1(Math.floor(t)) < .3) say(a, COLERE[Math.floor(h1(t * 3) * COLERE.length)], 2.4, "bad"); return; }
    if (perdu) { a.gown = true; a.act.mal = "perdu"; add.push("bracelet"); }
    if (T && T.wheel && !c) { const l = T.place.chair || T.place.pat, o = quais.get(l), [x, y] = endOf(l); bed = null; lie = false; C = { x: x + (o ? o[0] : 0), y: y + (o ? o[1] : 0), h: o ? o[2] : l.h }; }
    else if (T && bed && (T.kind === "move" || T.kind === "back")) { const z = T.kind === "back" ? c : S.carts.find((q) => q.at === bed.side && !q.mv && !q.pro); if (z && z.at === bed.side) { c = z; bed = null; } }
    else if (T?.kind === "move" && c && !c.mv && T.dest.side && c.at === T.dest.side) bed = T.dest;
    else if (c?.pro && !c.mv && p.place?.side && c.at === p.place.side && p.place.cartOf) c = p.place.cartOf;
    else if ((p.done && c && p.st === "box" && !p.moving) || (bed && p.doing === "rentre à la maison")) { bed = c = null; lie = false; k = "D"; }
    C ||= c && carts.get(c.id);
    if (bed || (lie && C)) {
      let x, y, h, z; if (bed) { [x, y] = bed.bed; h = bed.h; z = bed.z; if (bed.tube != null && bed.busy === p) x = scanX(bed); lit = { x: bed.bed[0], y: bed.bed[1], h, hw: bed.tube != null ? 2.4 : { radio: 3, bloc: 2.6 }[bed.kind] || 4.4, f: 4 }; } else { x = C.x + cos(C.h) * .5; y = C.y + sin(C.h) * .5; h = C.h; z = C.pro ? 6.4 : 6.6; lit = { x, y, h, hw: 3.1, f: 6.4 }; }
      a.fixed = a.lying = a.on = true; a.r = 0; k = bed ? "L" + bed.id : "L" + C.c.id; X = x; Y = y; H_ = h; a.bedZ = z; a.gown = p.old || p.inn || (i.grav > 1 && !!(F.bilan || F.rea)) || p.st === "bloc" || p.st === "lit"; a.cover = p.cardiac ? false : bed ? bed.kind !== "radio" && bed.kind !== "bloc" : a.gown;
      const u = h1(Math.floor(t / 13 + a.seed * 5) + a.seed), out = (sg.out_ && !p.stable && p.st !== "lit" && !p.old) || p.cardiac || p.st === "bloc" || p.bed?.kind === "reveil";
      a.pose = out ? "lieOut" : bed && (bed.tube != null || bed.kind === "radio") ? "lie" : p.belly && p.st === "lit" ? "lieLabor" : p.baby != null && now - p.baby < 30 ? "lieBaby" : acts ? (["exam", "syn", "lit", "bell"].includes(acts.kind) ? "lieTalk" : "lieArm") : sg.hurt && !ok && !p.old ? "lieHurt" : p.moving ? "lie" : p.inn ? (!p.bell && u < (nuit ? .93 : .38) ? "lieSleep" : a.visit ? "lieTalk" : u < .6 ? "lieRead" : u < .78 ? "liePhone" : "lie") : sg.sleepy || (p.wait > 25 && u < .4) ? "lieSleep" : u < .35 && i.grav < 3 ? "liePhone" : "lie";
      if (a.pose === "lieRead") add.push("paper"); if (a.pose === "liePhone") add.push("phone"); a.sleeping = a.pose === "lieSleep"; a.act.cpr = p.cpr && t - p.cpr < .3; const q = by || a.visit; if (q) a.act.toward = (q.tx - a.tx) * uy_(a) - (q.ty - a.ty) * ux_(a) > 0 ? -1 : 1;
      const mon = p.bed ? p.bed.mon : p.place?.mon && !p.moving; if (mon && (p.old || F.bilan || F.rea || p.st === "bloc" || p.bed?.kind === "reveil")) add.push("electrodes"); if (p.cardiac || (i.grav === 4 && p.place?.kind === "sauv") || p.st === "bloc" || (p.old && p.bed?.mod.id === "rea")) add.push("oxygen"); if (p.old || F.bilan) add.push("bracelet"); a.drip = !!((F.bilan && (i.bio || i.grav > 1)) || F.rea);
    } else if (C) { a.fixed = a.sitting = a.on = true; a.r = 0; k = "F"; X = C.x + cos(C.h) * .6; Y = C.y + sin(C.h) * .6; H_ = C.h; a.pose = "ride"; a.seatZ = 4.7; a.gown = p.old; }
    else if (p.mv) { k = "D"; if (passe(a, k)) return; follow(a, p, 7); a.pose = R ? R.pas : mine ? mx.pas || sg.walk || "walk" : perdu ? "petit" : "walk"; if (a.pose === "walk" && add.includes("cane")) a.pose = "canne"; a.held = p.belly ? "back" : R ? R.tient : mine && !mx.mal ? sg.hold : null;
      // Au moment de partir : un merci, un regard à son plâtre, un essai de béquilles. Puis on y va.
      if (R && p.done && !a.salue && a.seen && !saut) { a.salue = true; if (R.geste) { a.adieu = R.geste === "essaie" ? 1.7 : 1.5; a.arret = null; const l = R.geste === "essaie" ? BEQUILLE : R.geste === "admire" ? PLATRE : ADIEU; if (h1(a.seed * 77) < .6) say(a, l[Math.floor(h1(a.seed * 33) * l.length)], 2.4, "good"); } }
      if (a.adieu > 0 && R) { a.pose = R.geste; let m = 16, w = null; for (const z of folk.values()) if (z.s && z.tx != null && !z.s.mv) { const d = hyp(z.x - a.x, z.y - a.y); if (d < m) { m = d; w = z; } } if (w) faceTo(a, w.x, w.y); a.fixed = true; } }
    else if (p.sit && k !== "D") {
      a.fixed = true; a.r = 1.4; a.seatZ = p.sit.z; const rec = p.sit.rec;
      if (p.place?.kind === "kine" && p.act) { const B = p.place.mod.spots, y0 = B.bars.in[2][1] - 2, y1 = B.end.in[2][1], u = (t * .045 + a.seed) % 1, d = u < .46 ? u / .46 : u < .5 ? 1 : u < .96 ? 1 - (u - .5) / .46 : 0; if (passe(a, "D")) return; place(a, B.bars.in[2][0], y0 + (y1 - y0) * d, u < .48 || u > .98 ? N : S_, 60); a.pose = (u > .46 && u < .5) || u > .96 ? "idle" : "walk"; a.held = "bars"; return; }
      a.sitting = true; k = "S" + p.sit.pos; X = p.sit.pos[0]; H_ = S_; Y = p.sit.pos[1] + (rec ? -1.8 : { consult: -1.1, kine: 8.4 }[p.place?.kind] || (a.look.kid ? 1.1 : .5));
      a.pose = acts ? (rec ? "recline" : acts.kind === "tri" || acts.kind === "plug" ? "sitArm" : "sitTalk") : rec ? pick(a, 2, 16, ["recline", "reclineSleep", "recline"]) : p.wait > 40 && h1(Math.floor(t / 14) + a.seed) < .4 ? "sitTap" : rude ? pick(a, 3, 14, mx.mal === "souffle" || mx.mal === "avc" ? ["sit"] : ["sit", "sit", "sitSlump", "sit", "sitCoudes"]) : pick(a, 3, 14, nuit ? ["sit", "sitSleep", "sitSleep", "sitPhone", "sitCoudes", "sitEtire"] : a.look.kid ? ["sit", "sit", "sitPhone", "sitWatch"] : a.look.old ? ["sit", "sitSleep", "sitRead", "sit", "sitWatch"] : ["sit", "sitPhone", "sitCross", "sitRead", "sitWatch", "sit", "sitEtire", "sitCoudes", "sitPhone"]);
      a.sleeping = /Sleep/.test(a.pose); if (mine && !mx.mal && sg.hold && /^(sit|sitWatch)$/.test(a.pose)) a.held = sg.hold; if (a.pose === "sitPhone") add.push("phone"); if (a.pose === "sitRead") add.push("paper"); if (acts?.kind === "tri") add.push("cuff"); if (rec) add.push("bracelet");
    } else { k = "D"; if (passe(a, k)) return; stand(a, p.at); a.pose = p.act && !p.old ? "talk" : rude ? "idle" : p.wait > 30 ? pick(a, 4, 9, ["cross", "montre", "idle", "baille"]) : pick(a, 4, 11, ["idle", "idle", "montre", "idle"]); if (mine && !mx.mal && sg.hold) a.held = sg.hold; if (R?.tient && a.pose === "idle") a.held = R.tient; }
    if (k !== "D") { if (!passe(a, k, X, Y, H_, lit)) { place(a, X, Y, H_, 120); if (C && !bed) { a.ex *= .8; a.ey *= .8; a.h = a.th; } } a.lit = lit; if (a.pas) { a.cover = false; a.on = false; } }
    if ((sg.cough || R?.add.includes("mouchoir")) && !p.old && !(ok && !R) && a.pose !== "lieOut" && a.act.cough <= 0 && h1(Math.floor(t * 1.3) + a.seed * 9) < .03) a.act.cough = 1.1;
  };
  // Un enfant n'est jamais seul : son parent marche à côté, attend près de lui, et le suit au box.
  const parent = (p, a) => {
    const b = a.par || (a.par = actor("par" + p.id, lookOf(p.info.seed * 3.3 + 7, { age: 38, f: p.info.seed % 2 < 1 }), h1(p.info.seed), { nom: "", own: true })), ux = cos(a.h), uy = sin(a.h), C = p.cart && carts.get(p.cart.id); b.doing = "accompagne " + p.nom; b.add = []; b.held = null; b.fixed = false; b.al = a.al;
    if (p.bed || C) { if (C && C.v > .5) { place(b, C.x + ux * 5 - uy * 7.2, C.y + uy * 5 + ux * 7.2, C.wheel || C.rev ? C.h : C.h + PI, 40); b.pose = "walk"; } else { place(b, a.tx - 6.2, a.ty + 8.5, E); faceTo(b, a.tx, a.ty - 2); b.pose = pick(b, 1, 8, ["listen", "talk", "idle"]); } }
    else if (p.sit) { place(b, p.sit.pos[0] + 3.3, p.sit.pos[1] + 6.8, N); faceTo(b, a.tx, a.ty); b.pose = pick(b, 1, 9, ["idle", "talk", "read"]); if (b.pose === "read") b.add = ["phone"]; } else { const f = p.mv && !H.hall(a.tx, a.ty) ? 0 : 1; b.cote = (b.cote ?? f) + (f - (b.cote ?? f)) * min(1, 4 * dt); const c = b.cote, l = 4.6 * c, k = 1.5 + 3.4 * (1 - c); place(b, a.tx + uy * l - ux * k, a.ty - ux * l - uy * k, a.th, 24); b.pose = p.mv ? "walk" : "talk"; } return b;
  };

  /* ---------- Les brancards ---------- */
  const rolling = (c, C) => {
    C.rider = c.rider && folk.get(c.rider.id); C.v = 0; C.rev = false; const k = Math.exp(-5 * dt);
    if (c.mv) {
      const m = c.mv, px = C.x, py = C.y, ph = C.h, u = elan(m, .8);
      if (!m.path) { const sort = c.pro && m.from === H.west.amb && C.bay; m.path = c.wheel ? buildPath(H, m, 3.6, 7) : manoeuvre(H, m, 4.2, sort ? [[C.bay[0], C.bay[1] + 39], [C.bay[0], 59]] : null); if (sort) { [C.x, C.y] = m.path.p[0]; C.h = m.path.h[0]; } }
      if (C.mv !== m) { C.mv = m; const q = m.path.p[0], d = C.x == null ? 99 : hyp(q[0] - C.x, q[1] - C.y); C.jx = d < 40 ? C.x - q[0] : 0; C.jy = d < 40 ? C.y - q[1] : 0; }
      const s = m.path.len * u, z = c.wheel ? locate(m.path, s) : poseA(m.path, s), h = c.wheel ? headAlong(m.path, s) : z[2]; C.jx *= k; C.jy *= k; C.x = z[0] + C.jx; C.y = z[1] + C.jy; if (px == null) C.h = h; C.h = wrap(C.h + wrap(h - C.h) * min(1, (c.wheel ? 9 : 18) * dt));
      const v = px == null || !dt ? 0 : hyp(C.x - px, C.y - py) / dt; C.rev = !c.wheel && !!z[3]; C.v = v + (px == null || !dt || c.wheel ? 0 : abs(wrap(C.h - ph)) * 9 / dt); C.wd += v * dt * (c.wheel || C.rev ? 1 : -1);
    } else { let [x, y] = endOf(c.at); let h = c.at === H.west.amb ? O : c.at.h; const q = quais.get(c.at); if (q) { x += q[0]; y += q[1]; h = q[2]; } const px = C.x, py = C.y; if (C.x == null || hyp(C.x - x, C.y - y) > 60) { C.x = x; C.y = y; C.h = h; } C.x += (x - C.x) * (1 - k); C.y += (y - C.y) * (1 - k); C.h = wrap(C.h + wrap(h - C.h) * (1 - k)); if (px != null && dt) C.v = min(6, hyp(C.x - px, C.y - py) / dt); }
  };

  /* ---------- Les secours, la rue ---------- */
  const BAYS = [[-21, 0], [-47, 0], [-73, 0]], COLORS = ["#F4796B", "#5BB7E5", "#FFCB47", "#8FCF7A", "#FFFFFF", "#B7A3E8", "#5D7FC9"];
  const rescue = (ev) => { const b = BAYS.find((q) => !vehs.some((v) => v.bay === q && !v.left)); if (!b) return; const g = ev.i.grav; vehs.push({ model: g === 4 ? "smur" : ev.burst || ev.i.seed % 2 < 1 ? "vsav" : "ambulance", bay: b, t0: ev.t, ev, siren: g > 2 || ev.burst, h: N, wd: 0, open: 0, C: null }); };
  const drive = (v) => {
    const [bx, by] = v.bay, px = v.x, py = v.y; if (v.C?.gone && v.out == null) v.out = now + .5; else if (!v.C && v.out == null && now > v.t0 + 40) v.out = now;
    if (v.out == null || now < v.out) { const u = clamp((now - v.t0 + 3) / 2.7, 0, 1), e = 1 - (1 - u) ** 2, k = ease((170 - (330 + (by - 330) * e)) / (170 - by)); v.y = 330 + (by - 330) * e; v.x = -91 + (bx + 91) * k; v.want = u >= 1 && v.out == null ? 1 : 0; }
    else { const u = clamp((now - v.out) / 3, 0, 1), e = u * u; v.want = 0; v.y = by + (-190 - by) * e; v.x = bx + (-91 - bx) * ease((by - v.y) / 90); v.left = u > .35; if (u >= 1) v.dead = true; }
    const d = px == null ? 0 : hyp(v.x - px, v.y - py); if (d > .01) v.h = wrap(v.h + clamp(wrap(Math.atan2(v.y - py, v.x - px) - v.h), -2.5 * dt, 2.5 * dt)); v.wd += d; v.vel = dt ? d / dt : 0; v.open += clamp(v.want - v.open, -1.8 * dt, 1.8 * dt);
  };
  const crewOf = (C, c) => {
    const role = { vsav: "sp", smur: "smur" }[c.crew] || "amb", ux = cos(C.h), uy = sin(C.h), go = C.v > .5, busy = c.rider && !c.mv; C.crew ||= Array.from({ length: role === "smur" ? 3 : 2 }, (_, i) => actor("c" + c.id + i, lookOf(c.id * 7.3 + i * 31, { role, f: h1(c.id + i) < .5, age: 34 }), h1(c.id + i * .37), { own: true, nom: "", role }));
    // Le premier pousse, aux pieds. Le deuxième marche à la tête, côté mur ; le troisième suit. Devant une porte, ils se rangent derrière.
    const m = C.x > 0 ? H.modAt(C.x, C.y) : null, serre = m && C.y - m.y < 58 && !go ? 1 : m && C.y - m.y < 52 ? 1 : 0; C.serre = (C.serre ?? serre) + (serre - (C.serre ?? serre)) * min(1, 3.5 * dt); const q = C.serre, sas = m?.id === "sas";
    C.crew.forEach((a, i) => {
      let f = [BRAS, -3, 19][i], sd = [0, 7.4, 4.6][i]; if (i === 1) { f += ((sas && !go ? 6 : 16.5) - f) * q; sd += ((sas && !go ? -6.5 : 5.6) - sd) * q; } if (i === 2) { f += (17.5 - f) * q; sd += (-4.8 - sd) * q; }
      a.add = []; place(a, C.x + ux * f - uy * sd, C.y + uy * f + ux * sd, i && (C.rev || !go) ? C.h : C.h + PI, 160); a.turn = i ? 7 : 14; a.grip = null; a.fixed = i === 0; a.back = i === 0 && C.rev; if (!i) { C.pusher = a; if (go || !busy) a.grip = barre(C, false); } a.pose = i === 0 ? (go ? "push" : busy ? pick(a, 1, 9, ["pushIdle", "pushIdle", "cross"]) : "pushIdle") : go ? "walk" : busy ? pick(a, 1, 7, ["talk", "write", "cross", "listen"]) : "idle"; if (a.pose === "write") a.add = ["clipboard"]; if (!go && i) faceTo(a, C.x - ux * 5, C.y - uy * 5); a.doing = { sp: "pompier", smur: "équipe du SMUR", amb: "ambulancier" }[role] + (busy ? ", attend une place" : "");
    });
  };
  const street = () => {
    if ((nextCar -= dt) < 0) { nextCar = 5 + 11 * Math.random(); const d = Math.random() < .5; if (cars.length < 4) cars.push({ model: "car", x: d ? -109 : -97, y: d ? -240 : 390, h: d ? S_ : N, v: 62 + 26 * Math.random(), wd: 0, open: 0, col: COLORS[Math.floor(Math.random() * 7)] }); }
    for (const c of cars) { const g = c.h > 0 ? 1 : -1; let v = c.v; for (const o of [...cars, ...vehs]) if (o !== c && abs(o.x - c.x) < 14 && (o.y - c.y) * g > 0 && (o.y - c.y) * g < 70) v = min(v, (o.v ?? o.vel) * .8); c.y += g * v * dt; c.wd += v * dt; c.vel = v; } cars = cars.filter((c) => c.y > -250 && c.y < 400);
    if ((nextWalk -= dt) < 0) { nextWalk = 5 + 11 * Math.random(); const s = Math.random() * 999, up = Math.random() < .5, u = Math.random(); if (walkers.length < 5) walkers.push(actor("w" + s, lookOf(s, { age: u < .15 ? 9 : u > .85 ? 80 : 20 + 45 * Math.random(), f: Math.random() < .5 }), s % 1, { own: true, up, v: 12 + 6 * Math.random(), wx: -128 + 6 * Math.random(), wy: up ? 330 : -110, doing: "passe dans la rue", nom: "", pose: "walk", add: u > .85 && h1(s + 3) < .6 ? ["cane"] : h1(s) < .4 ? ["bag"] : [], held: u <= .85 && h1(s) < .4 ? "bag" : null })); { const w = walkers.at(-1); if (w?.add.includes("cane")) { w.pose = "canne"; w.v = 8; } } }
    for (const a of walkers) { a.wy += (a.up ? -1 : 1) * a.v * dt; a.al = min(1, a.al + dt); place(a, a.wx, a.wy, a.up ? N : S_, 40); } walkers = walkers.filter((a) => a.wy > -120 && a.wy < 335);
  };

  /* ---------- Ceux qui font tourner la maison : on ne les commande pas ---------- */
  const cast = () => {
    const A = (k, role, seed, f, doing, nom, run) => extra.push(actor(k, lookOf(seed, { role, f, age: 38 }), h1(seed), { nom, doing, role, run, own: true, add: [] })), m = H.byId, PROP = { phoneCall: ["phone"], read: ["tablet"], drink: ["cup"], write: ["clipboard"] }, act = (a, n, d, l) => { a.pose = pick(a, n, d, l); a.add = PROP[a.pose] || []; };
    // Aller et venir d'un lieu à l'autre, au pas.
    const roam = (a, locs, stay, f) => {
      const w = (a.w ??= { i: 0, t: stay * (.3 + a.seed) }); if (w.P) { w.s += 15 * dt; if (w.s < w.P.len) { const z = locate(w.P, w.s); place(a, z[0], z[1], Math.atan2(z[3], z[2]), 30); a.pose = "walk"; a.add = []; return; } w.P = null; w.t = stay * (.7 + .6 * h1(t)); }
      stand(a, locs[w.i], 30); f(a, w.i); if ((w.t -= dt) < 0 && locs.length > 1) { const j = (w.i + 1 + Math.floor(h1(t * 3) * (locs.length - 1))) % locs.length; w.P = buildPath(H, { from: locs[w.i], to: locs[j] }, 7.4, 4); w.s = 0; w.i = j; }
    };
    for (const [i, q] of m.hall.spots.adm.entries()) A("adm" + i, "adm", 41 + i * 9, i === 0, "accueille et enregistre", ["Nadia", "Bruno"][i], (a) => { place(a, q[0], q[1], S_); a.fixed = true; let busy = false; for (const b of folk.values()) if (b.p?.act && !b.p.mv && !b.p.place && abs(b.tx - q[0]) < 4 && abs(b.ty - m.hall.y - 17.8) < 5) busy = true; if (busy) { a.pose = sin(t * .8 + a.seed) > 0 ? "talk" : "type"; a.add = []; } else act(a, 1, 8, ["type", "type", "phoneCall", "type", "drink"]); });
    A("guard", "guard", 77, false, "veille sur l'entrée", "Moussa", (a) => roam(a, [H.at("w1", O, [5.4, m.hall.y + 47.4])], 22, (b) => act(b, 1, 9, ["cross", "idle", "idle"])));
    for (const [k, i, nom] of [["radio", 1, "Élise"], ["scan", 2, "Omar"], ["irm", 3, "Julie"]]) { for (const [z, q] of H.of(k).entries()) A("manip" + k + z, "manip", 90 + i * 13 + z * 41, z ? i === 2 : i !== 2, "", z ? ["", "Adil", "Coralie", "Rémi"][i] : nom, (a) => { stand(a, q.op); a.fixed = true; const dn = S.down[q.mod.id] > now; if (dn) act(a, 1, 9, ["phoneCall"]); else if (q.busy) act(a, 1, 9, ["type"]); else act(a, 1, 10, ["type", "read", "drink", "idle"]); a.doing = dn ? "appelle le dépannage" : q.busy ? "surveille l'examen" : "prépare l'examen suivant"; }); }
    if (m.labo) A("lab", "lab", 133, true, "analyse les prélèvements", "Agnès", (a) => roam(a, [m.labo.spots.bench, m.labo.spots.desk], 13, (b, i) => { if (i) act(b, 1, 9, ["type"]); else { act(b, 2, 6, ["care", "exam", "write"]); if (b.pose !== "write") b.add = ["tubes"]; } }));
    if (m.pharma) { const q = m.pharma.spots, I = q.in.in, L = q.shelf.map(([x, y]) => ({ n: q.in.n, h: N, in: [...I.slice(0, 3), [x, y + 1.2]] })).concat([{ n: q.in.n, h: S_, in: [...I.slice(0, 3), [q.shelf[1][0] + 3, I[2][1] + 2.4]] }]); A("pharma", "lab", 151, false, "prépare les traitements", "Victor", (a) => roam(a, L, 8, (b, i) => act(b, 1, 5, i === 3 ? ["type"] : ["look", "write"]))); }
    if (m.kine) A("coach", "manip", 171, true, "", "Clara", (a) => { const q = H.of("kine")[0], w = q?.who?.act ? folk.get(q.who.id) : null, c = m.kine.spots.coach; if (w && w.held === "bars") { place(a, c.in[2][0], w.ty + 2, O, 20); faceTo(a, w.tx, w.ty); a.pose = "talk"; a.add = []; a.doing = "fait marcher " + w.nom; } else { stand(a, c, 20); act(a, 1, 9, ["write", "idle", "drink"]); a.doing = "prépare la prochaine séance"; } });
    // Les services que le jeu ne commande pas vivent aussi : quelqu'un y travaille, quelqu'un y passe.
    const METIER = { isolement: ["ide", "surveille l'isolement", ["care", "write", "drip"]], platre: ["ide", "prépare les bandes de plâtre", ["care", "wash", "write"]], echo: ["manip", "règle l'échographe", ["type", "write", "care"]], endo: ["ide", "prépare l'endoscope", ["care", "gel", "write"]], steri: ["as", "stérilise les instruments", ["care", "look", "write"]], brules: ["ide", "prépare un bain", ["care", "gel", "write"]], uhcd: ["ide", "fait le tour des lits", ["write", "care", "listen"]], vaccin: ["ide", "prépare les vaccins", ["care", "write", "type"]], cafet: ["adm", "tient la cafétéria", ["care", "talk", "idle"]], admissions: ["adm", "remplit un dossier", ["type", "type", "phoneCall"]], cadres: ["adm", "cherche un remplaçant pour demain", ["phoneCall", "type", "write"]], archives: ["adm", "range un dossier", ["look", "read", "write"]], samu: ["doc", "répond au 15", ["phoneCall", "phoneCall", "type"]] }, PRENOM = ["Gaëlle", "Mehdi", "Solène", "Boris", "Aïcha", "Loïc", "Prisca", "Damien", "Yasmine", "Franck", "Odile", "Ibrahim", "Nora"];
    let nd = 0; for (const z of H.mods) { const q = z.m?.spots, k = z.sorte || z.id, J = METIER[k]; if (!q) continue; const n = nd++; if (q.agent && J) A("svc" + z.id, J[0], 401 + n * 13, h1(n * 2.7) < .5, J[1], PRENOM[n % 13], (a) => { stand(a, z.spots.agent); a.fixed = true; act(a, 1, 8, J[2]); }); if (z.spots.sieges) A("svs" + z.id, null, 521 + n * 17 + S.garde.seed % 40, h1(n * 3.1) < .5, { culte: "se recueille", mortuaire: "se recueille", palliatif: "veille un proche", cafet: "boit un café" }[k] || "", "", (a) => { stand(a, [].concat(z.spots.sieges)[0]); a.fixed = true; act(a, 1, 10, k === "cafet" ? ["drink", "read"] : ["idle", "listen"]); }); }
    if (m.pause) for (const i of [0, 1]) A("pause" + i, i ? "ide" : "as", 201 + i * 17, !!i, "fait sa pause", ["Olivier", "Maude"][i], (a) => { stand(a, m.pause.spots.seats[i ? 2 : 1]); a.fixed = true; act(a, i, 7, ["drink", "talk", "listen", "read"]); if (a.pose === "read") a.add = ["phone"]; else { const o = extra.find((b) => b.key === "pause" + (1 - i)); if (o?.tx != null) faceTo(a, o.tx, o.ty); } });
    if (m.patio) A("patio", null, 311 + S.garde.seed % 40, true, "prend l'air dans le patio", "", (a) => roam(a, m.patio.spots.flaner, 11, (b, i) => act(b, i, 8, ["phoneCall", "idle", "look"])));
    if (m.familles) for (const i of [0, 1]) A("fam" + i, null, 341 + i * 19 + S.garde.seed % 30, !i, "attend des nouvelles d'un proche", "", (a) => { stand(a, m.familles.spots.seats[i]); a.fixed = true; act(a, i, 8, ["talk", "listen", "drink"]); const o = extra.find((b) => b.key === "fam" + (1 - i)); if (o?.tx != null) faceTo(a, o.tx, o.ty); });
    // Les visites, de jour : quelqu'un au chevet, qui parle, ou qui lit quand l'autre dort.
    const hr = (S.garde.start / 60) % 24, jour_ = hr >= 9 && hr < 21; for (const [j, q] of H.places.filter((z) => z.ward).entries()) A("vis" + j, null, 230 + j * 23 + S.garde.seed % 50, h1(j) < .5, "", "", (a) => {
      const p = q.who, w = p && folk.get(p.id); a.hide = !(w && p.old && p.bed === q && !/^est tombé/.test(p.doing || "") && (p.doing === "a de la visite" || (jour_ && (h1(j * 3.1 + S.garde.seed) < .4 || q.ward === "pedia")))); if (a.hide) { a.tx = null; a.al = 0; return; } const work = S.open.some((T) => T.p === p && T.state === "doing"); w.visit = a; a.doing = "rend visite à " + p.nom; place(a, q.bed[0] - 6.4, q.bed[1] + (work ? 11 : 2.5), E); faceTo(a, w.tx, w.ty - 3); act(a, 1, w.sleeping ? 11 : 6, work ? ["idle"] : w.sleeping ? ["read", "idle", "listen"] : ["talk", "listen"]); if (a.pose === "read") a.add = ["paper"];
    });
  };

  /* ---------- Le dessin ---------- */
  const pal = (o, cols) => { for (let j = 0; j < 8; j++) { const c = cols[j] || WHITE, q = o + (48 + j) * 4; R[q] = c[0]; R[q + 1] = c[1]; R[q + 2] = c[2]; R[q + 3] = 1; } }, solid = (o, hex) => pal(o, Array(8).fill(rgb(hex)));
  const roomDim = (x, y) => { if (x < 0) return 0; const m = H.modAt(x, y); return !m ? (floorZ(x, y) > 1 ? 2 : 0) : m.id === "patio" && y < m.y + 46 ? 0 : 2 + (y - m.y > 47 ? 0 : dims.get(m) || 0); };
  const row = (al, ink, fz, x, y) => { const o = gl.row(al, ink, fz); if (o >= 0) R[o + 227] = roomDim(x, y); return o; };
  const thing = (name, x, y, z, h, { hex = null, a = 1, sx = 1, sy = sx, sz = sx, nb = 1, sh = true, ink = 1, duo = null } = {}) => { const o = row(a, ink, floorZ(x, y), x, y); if (o < 0) return -1; writeRigid(R, o, x, y, z, h, sx, sy, sz, nb); if (hex) solid(o, hex); if (duo) pal(o, [WHITE, WHITE, WHITE, WHITE, WHITE, WHITE, rgb(duo[1]), rgb(duo[0])]); gl.draw(name, o, sh); return o; };
  const HIDE = { crutches: /^(sit|lie|ride|recl)/, cane: /^(sit|lie|ride|recl)/, teddy: /^lie/, haricot: /^(sitPhone|sitRead|liePhone|lieRead|sitCoudes|sitEtire)/, sachet: /^(sitPhone|sitRead|lie)/, solaires: /^lie/, mouchoir: /^(sitPhone|sitRead|lie)/ }, MARCHE = { walk: 1, limp: 1, crutch: 1, push: 1, cloche: 1, traine: 1, petit: 1, raide: 1, canne: 1, roule: 1 };
  // Le dossier est réglé selon l'endroit et l'état, pas selon ce que fait le patient : il ne se relève pas pour lire puis se rallonger.
  const dos = (a) => { const p = a.p, b = p?.bed, v = p?.cardiac || p?.st === "bloc" || b?.tube != null || b?.kind === "radio" || b?.kind === "bloc" || (p?.info.grav === 4 && !p.stable) || SIGNS[p?.info.motif]?.out_ ? .1 : b?.fixed ? .3 : .5; return (a.dos = a.dos == null ? v : a.dos + clamp(v - a.dos, -.18 * dt, .18 * dt)); };
  const person = (a) => {
    if (a.hide || a.tx == null) return; settle(a); const z = floorZ(a.x, a.y); a.off = !vis(a.x, a.y, 18); if (a.off || a.al <= .02) { a.body.hx = a.x; a.body.hy = a.y; a.body.hz = z + 13; return; }
    const A = a.act; A.seatZ = a.seatZ; A.bedZ = a.bedZ + (a.p?.choc && t - a.p.choc < .34 ? 1.5 * sin(PI * (t - a.p.choc) / .34) : 0); A.back = a.lying ? dos(a) : 0; A.grip = a.grip || (a.prise ? a.mains : null); A.tuck = a.lying && !a.pas && !a.sol && !!a.p?.bed?.ward && !a.p.belly && !a.p.cardiac; A.gaze = !a.lying && a.face ? clamp(wrap(Math.atan2(a.face.y - a.y, a.face.x - a.x) - a.h), -.9, .9) : null; if (a.hop) { A.hop = a.hop; a.hop = 0; }
    let ps = a.pose; if (!MARCHE[ps] && !a.lying && !a.sitting && !a.grip && (a.pas2 || hyp(a.ex, a.ey) > 1.2)) ps = "walk"; const deb = !a.lying && !a.sitting && !a.on; if (deb && a.add.includes("crutches")) { if (ps === "walk") ps = "crutch"; else if (ps === "idle") ps = "crutchIdle"; } const rol = deb && a.add.includes("rollator"); a.rol = clamp((a.rol || 0) + (rol ? 4 : -4) * dt, 0, 1); if (rol && ps === "walk") ps = "roule"; if (a.grip && MARCHE[ps] && ps !== "push") ps = "walk";
    if (rol) { const c = cos(a.h), n = sin(a.h), q = (l) => [a.x + c * 2.5 + n * l, a.y + n * 2.5 - c * l, z + 8.1]; A.grip = [q(2.3), q(-2.3)]; } A.mainsPrises = a.prise;
    // De quel côté va-t-on, vu du corps : devant, derrière, de côté. Les pas suivent.
    const ux = cos(a.h), uy = sin(a.h), vf = a.mx * ux + a.my * uy, vl = a.mx * uy - a.my * ux, D = (a.dir ??= [0, 1]), rec = vf < -.35 * abs(vl) ? true : vf > .35 * abs(vl) ? false : !!a.rec, l = hyp(vf, vl); a.rec = rec;
    if (l > .02) { const g = rec ? -1 : 1, k = min(1, 14 * dt); D[0] += (vl / l * g - D[0]) * k; D[1] += (vf / l * g - D[1]) * k; } const debout = !a.lying && !a.sitting && !a.on && !/^(sit|lie|ride|recl|play|crutch|essaie|cloche)/.test(ps); A.cote = debout ? min(1, abs(D[0])) : 0;
    animate(a.body, A, ps, dt, rec ? -a.moved : a.moved, /^(lie|sit|ride|recl)/.test(ps) ? (a.sitting ? a.held : null) : a.held);
    if (debout) {
      poser(a.body, A, a.x, a.y, a.h, dt, !!MARCHE[ps], D, rec); const q = a.body.cur, v = a.body.sp, k = min(1, 8 * dt);
      // Le regard part le premier, le corps se penche dans le virage, en avant quand il part, en arrière quand il s'arrête.
      a.lead = (a.lead || 0) + (clamp(wrap(a.th - a.h) * .9 + a.vh * .1, -.75, .75) - (a.lead || 0)) * k; a.pen = (a.pen || 0) + (clamp(a.vh * v * .0022, -.15, .15) - (a.pen || 0)) * k; a.vit = (a.vit ?? v) + (v - (a.vit ?? v)) * min(1, 5 * dt); if (A.gaze == null) q[G.NW] += a.lead; q[G.CR] -= a.pen; q[G.CP] += clamp((v - a.vit) * .02, -.12, .16);
    } else lacher(a.body);
    const o = row(a.al, 1.2, z, a.x, a.y); if (o < 0) return; pal(o, teinter(a.look.pal, a.teint, a.tk)); writeBody(R, o, a.body, A, a.x, a.y, z, a.h); const add = a.add.filter((n) => !(HIDE[n] && HIDE[n].test(ps))); const duvet = A.tuck; a.duv = duvet ? min(1, (a.duv ?? 1) + 2.5 * dt) : 0; if (a.lying && a.cover && !duvet) add.push("blanket"); if (duvet) thing("duvet", a.tx, a.ty, z, S_, { a: a.duv, sz: 1 + .012 * sin(t * 1.9 + a.seed * 9), duo: [["#A9C8FA", "#BFE6D0", "#FFD9AE", "#D9C8F7"][Math.floor(a.seed * 4)], "#FFFFFF"] });
    if (decor === "grippe" && !a.look.kid && !a.lying && (a.s || a.p || a.run) && a.seed > .25 && !add.includes("mask")) add.push("mask"); if (!a.role && !a.gown && !a.lying && ((decor === "match" && a.seed < .7) || (decor === "verglas" && a.x < -4))) add.push("scarf");
    if (a.rol > .02 && a.p) thing("rollator", a.x + cos(a.h) * 4.7, a.y + sin(a.h) * 4.7, z, a.h, { a: a.rol * a.al }); let w = dress(a.look, { gown: a.gown, add: add.filter((n) => n !== "rollator") }); if (add.includes("scrubcap")) w = w.filter((n) => !/^(hair|calot|veil|coat|tunic|stetho|sleeves|serretete|casque|bonnet)/.test(n)); for (const m of w) gl.draw(m, o, !(duvet && /^(legs|gown|cast|botte|splint|band[KC])/.test(m))); gl.draw(a.body.cur[G.MO] > .3 ? "mouthO" : "mouth", o, false);
    if (a.roue) { const q = a.roue, z = floorZ(q.x, q.y), o = row(q.al, 1, z, q.x, q.y); if (o >= 0) { writeRigid(R, o, q.x, q.y, z, q.h, 1, 1, 1, rig.wheelchair.length); turnBone(R, o, 1, rig.wheelchair[1], -q.wd / 2.9); gl.draw("wheelchair", o); } }
    if (a.kart) { const q = a.kart; thing("crash", q.x, q.y, floorZ(q.x, q.y), q.h + PI / 2, { a: q.al }); }
    if (a.mop && !a.mop.hide) { const m = a.mop; thing("mopbucket", m.x, m.y, floorZ(m.x, m.y), (m.h ?? a.h) + PI); const q = row(1, 1, FL, m.x, m.y); if (q >= 0) { writeStick(R, q, m.f, m.top, a.h + PI / 2 + (m.wy || 0)); gl.draw("mopstick", q); } }
  };
  // Les roulettes s'alignent sur leur chemin, chacune le sien quand le brancard tourne ; la poche de perfusion balance à chaque à-coup.
  const roulettes = (R, o, pv, C) => {
    const ux = cos(C.h), uy = sin(C.h), q = (C.rl ??= { a: [0, 0, 0, 0], x: C.x, y: C.y, h: C.h, vx: 0, vy: 0, p: 0, r: 0, dp: 0, dr: 0 }), d = max(dt, 1e-3), vx = (C.x - q.x) / d, vy = (C.y - q.y) / d, w = wrap(C.h - q.h) / d; if (dt) {
      for (let i = 0; i < 4; i++) { const [X, Y] = pv[2 + i], rx = ux * Y + uy * X, ry = uy * Y - ux * X, a = vx - w * ry, b = vy + w * rx, v = hyp(a, b); if (v > 1.2) q.a[i] = wrap(q.a[i] + wrap(Math.atan2(b, a) - C.h - q.a[i]) * min(1, .55 * v * dt)); }
      const ax = clamp((vx - q.vx) / d, -90, 90), ay = clamp((vy - q.vy) / d, -90, 90), n = max(1, Math.ceil(dt / .017)), e = dt / n; for (let i = 0; i < n; i++) { q.dp += (-52 * q.p - 2 * q.dp + (ax * ux + ay * uy) * .16) * e; q.dr += (-52 * q.r - 2 * q.dr + (ax * uy - ay * ux) * .16) * e; q.p = clamp(q.p + q.dp * e, -.45, .45); q.r = clamp(q.r + q.dr * e, -.45, .45); }
      q.x = C.x; q.y = C.y; q.h = C.h; q.vx = vx; q.vy = vy; }
    for (let i = 0; i < 4; i++) turnBone(R, o, 2 + i, pv[2 + i], 0, 0, q.a[i]); turnBone(R, o, 6, pv[6], q.p, q.r);
  };
  const cartOf = (C, c) => {
    if (!vis(C.x, C.y, 22) || C.al <= .02) return; const model = c.wheel ? "wheelchair" : c.pro ? "stretcherPro" : "stretcher", z = floorZ(C.x, C.y), o = row(C.al, 1, z, C.x, C.y); if (o < 0) return; writeRigid(R, o, C.x, C.y, z, C.h, 1, 1, 1, rig[model].length);
    if (c.wheel) turnBone(R, o, 1, rig.wheelchair[1], -C.wd / 2.9); else { const r = C.rider, b = r ? r.dos ?? .5 : .28; C.bk = (C.bk ?? b) + (b - (C.bk ?? b)) * min(1, 3 * dt); turnBone(R, o, 1, rig[model][1], C.bk * .62); roulettes(R, o, rig[model], C); if (r?.drip) gl.draw("ivArm", o); if (!r && dirty.has(c)) gl.draw("sheetlump", o, false); } gl.draw(model, o);
  };
  const vehicle = (v) => {
    if (!vis(v.x, v.y, 60)) return; const r = rig[v.model], o = gl.row(1, 1, 0); if (o < 0) return; writeRigid(R, o, v.x, v.y, v.vel > 4 ? .05 * sin(t * 23) : v.model === "car" ? 0 : .025 * sin(t * 31), v.h, 1, 1, 1, 8); for (const i of [1, 2]) turnBone(R, o, i, r[i], -v.wd / 4);
    if (r[3]) { const e = ease(v.open), f = (k) => (v.siren && v.vel > 2 ? ((t * 2.6 + k) % 1 < .5 ? 1.25 : .15) : .3); turnBone(R, o, 3, r[3], 0, 0, 1.75 * e); turnBone(R, o, 4, r[4], 0, 0, -1.75 * e); R[o + 233] = f(0); R[o + 234] = f(.5); } if (v.col) solid(o, v.col); gl.draw(v.model, o);
  };
  const door = (d) => {
    const ax = d.ax === "x"; let near = 0; for (const a of all) { if (a.moved < .02 || a.lying) continue; const p = ax ? a.y - d.y : a.x - d.x, q = abs(ax ? a.x - d.x : a.y - d.y); if (q > d.w / 2 + 1 || abs(p) > 11) continue; if (abs(p) < 4 || abs(ax ? sin(a.h) : cos(a.h)) > .75) { near = 1; break; } } if (!near) for (const C of carts.values()) if ((ax ? abs(C.x - d.x) < d.w / 2 + 2 && abs(C.y - d.y) < 13 && (C.y < d.y + 8 || abs(sin(C.h)) > .8) : abs(C.y - d.y) < 9 && abs(C.x - d.x) < 22) && (C.v > .5 || abs(ax ? C.y - d.y : C.x - d.x) < 11)) { near = 1; break; } d.o += clamp(near - d.o, -1.7 * dt, 3.4 * dt); if (!vis(d.x, d.y)) return;
    const two = d.w > 13, w = d.w / (two ? 2 : 1), e = ease(d.o); for (const s of two ? [-1, 1] : [1]) { const m0 = ax ? d.x : d.y, c0 = m0 + (two ? s * (w / 2 + e * w * .93) : e * w * .93), u0 = max(c0 - w * .4925, d.a), u1 = min(c0 + w * .4925, d.b), c = (u0 + u1) / 2 - m0; if (u1 - u0 > .05) thing(d.glass ? "glasspane" : "slab", d.x + (ax ? c : 0), d.y + (ax ? 0 : c), FL, ax ? PI / 2 : 0, { hex: d.glass ? "#BFEAF5" : "#FFD9A0", sx: (u1 - u0) / 10, sy: .07, sz: .6, sh: false }); }      // le battant rentre dans son mur, il n'en ressort pas
  };
  // Les scopes montrent les vraies constantes du patient ; les postes, leur travail ; une machine en panne clignote.
  const screens = () => {
    for (const q of mons) {
      const p = q.who, F = p?.fl || {}; if (!p || !(p.bed === q || (p.cart && !p.moving)) || !(p.old || F.bilan || F.rea || p.st === "bloc" || q.kind === "reveil" || p.cardiac) || !vis(q.mon[0], q.mon[1])) continue;
      if (!p.vit) { let k = 0; p.vit = vitals(p.info, () => h1(p.info.seed + k++)); } if (p.stable) p.vit.tx.stable = true; if (F.soin) p.vit.tx.pain = true; live(p.vit, dt * .4); const ar = p.acts?.kind === "arret" ? p.acts : null, flat = (p.cardiac && !(ar && now - ar.t1 > ar.dur * .85)) || (p.info.motif === 15 && !p.stable && !p.old), hr = flat ? 0 : Math.round(p.vit.hr + 1.5 * sin(t * .3 + p.id));
      gl.screen(q.mon[0], q.mon[1] + .8, FL + 12, 4.8, 3.6, 1, t, hr / 60, hr, flat ? 71 : Math.round(min(100, p.vit.spo2 + .4 * sin(t * .17 + p.id))));
    }
    for (const [i, d] of desks.entries()) if (vis(d.x, d.y)) { if (S.down[d.mod.id] > now || S.down.info > now) { if (t % 1.2 < .8) thing("glow", d.x, d.y, d.z + .6, S_, { hex: "#EF4444", sx: .12, sy: .02, sz: .12, sh: false, ink: 0 }); } else gl.screen(d.x, d.y, d.z, 4.4, 2.6, d.im ? 3 : 2, t, d.im?.busy ? 1 : 0, 0, i * 3.7); }
  };
  const machines = () => {
    for (const q of H.places) {
      if (!vis(q.bed?.[0] ?? q.sit[0], q.bed?.[1] ?? q.sit[1])) continue; const st = (mach[q.id] ??= { g: 0, y: 0, x: q.bed?.[0] }), dn = S.down[q.mod.id] > now, on = !!q.busy;
      if (q.tube != null) { const cy = q.bed[1]; st.x += (scanX(q) - st.x) * min(1, 8 * dt); st.g += dt * (dn ? 0 : on ? 9 : .6); thing("slab", st.x, cy, FL + 5.4, PI / 2, { hex: "#F7FAFC", sx: 2, sy: .46, sz: .2 }); if (q.kind === "scan" && on) { const o = row(1, 1, FL, q.bed[0], cy); if (o >= 0) { writeRigid(R, o, q.mod.x + 5.9, cy, FL + 9.8, PI / 2); turnBone(R, o, 0, [0, 0, 0], st.g); R[o + 228] = dn ? .05 : on ? 1 : .25; gl.draw("gantry", o, false); } } }
      if (q.kind === "radio") { st.y += ((on ? 3.5 * sin(t * .6) : -2) - st.y) * min(1, 2 * dt); const o = thing("tubehead", q.bed[0], q.bed[1] + st.y, FL + 17, PI / 2); if (o >= 0) R[o + 228] = on && t % 3.2 < .22 ? 1.6 : on ? .7 : .3; }
      const p = q.who, a = p?.baby != null && folk.get(p.id); if (a) { const o = row(1, 1, FL, a.x, a.y); if (o < 0) return; if (now - p.baby < 30) writeRigid(R, o, a.x + .4, a.y - 3.4, FL + (a.bedZ || 5) + 4.4 + .06 * sin(t * 1.9), .2); else writeRigid(R, o, q.bed[0] + 9.6, q.bed[1] - 5.4, FL + 6, N); pal(o, [a.look.pal[0], a.look.pal[1], WHITE, WHITE, WHITE, rgb(p.info.seed % 2 < 1 ? "#FFC4D8" : "#A9D8F5"), rgb("#FFF6E8"), WHITE]); gl.draw("baby", o, false); }
    }
  };
  const MUD = { café: "#A9794A", eau: "#A8D8EE", boue: "#9C8468" };
  const floors = () => {
    for (const s of S.spills) {
      if (!vis(s.x, s.y)) continue; const T = s.T, on = T?.state === "doing", f = s.done ? 1 : on ? clamp((now - T.t1) / T.dur, 0, 1) : 0, j = Math.floor(s.seed) % 3, flat = { sz: 1, sh: false, ink: 0 }, k = s.r / 10 * (1 - .96 * ease(min(1, f * 1.08))) * min(1, (now - s.t0) * 4); s.k = (s.k ?? k) + (k - (s.k ?? k)) * min(1, 5 * dt);
      if (f < 1 && s.k > .02) thing("puddle" + j, s.x, s.y, FL + .02, s.seed, { hex: MUD[s.what], sx: s.k * 1.15, sy: s.k * .85, ...flat }); const e = s.done ? 1 - (now - s.done) / 8 : 1; if (f > .08 && e > .03) thing("puddle" + ((j + 1) % 3), s.x, s.y, FL + .012, 1 + s.seed, { hex: "#E4F5FB", a: .5 * e * min(1, f * 3), sx: s.r / 10 * 1.35, sy: s.r / 10, ...flat }); if (on || s.done) thing("wetsign", s.x - s.r - 2.6, s.y - 2, FL, .7);
    }
  };
  const birds = Array.from({ length: 6 }, (_, i) => ({ x: 20 + i * 80, y: -60 - i % 2 * 5, z: 0, h: 1, st: "sol", t: 2 + i * 3, i }));
  const nature = () => {
    const { X1, Y0, Y1, trees } = H, cherry = trees.filter((q) => q.m === "treeCherry");
    for (const [i, q] of trees.entries()) { if (!vis(q.x, q.y, 34)) continue; const n = rig[q.m].length, o = gl.row(1, 1, 0), gust = .6 + .4 * sin(t * .31 + q.x * .02); if (o < 0) break; R[o + 226] = q.z; writeRigid(R, o, q.x, q.y, q.z, i * 1.7, q.s, q.s, q.s, n); for (let b = 1; b < n; b++) turnBone(R, o, b, rig[q.m][b], .035 * gust * sin(t * 1.3 + i + b * 1.9), .04 * gust * sin(t * 1.05 + i * 1.3 + b * 2.3), 0, 1 + .012 * sin(t * 1.7 + b + i)); gl.draw(q.m, o); }
    for (const [i, q] of H.plants.entries()) if (vis(q.x, q.y)) { const o = thing("plant", q.x, q.y, FL, i, { nb: 2 }); if (o >= 0) turnBone(R, o, 1, rig.plant[1], .03 * sin(t * .9 + i), .03 * sin(t * .7 + i * 2)); }
    for (const b of birds) {
      b.t -= dt; if (b.st === "sol") { if (b.t < 0) { b.st = "vol"; b.T = b.t = 6 + 4 * Math.random(); b.x0 = b.x; b.y0 = b.y; b.x1 = 10 + (X1 - 20) * Math.random(); b.y1 = Math.random() < .5 ? Y1 + 14 + 12 * Math.random() : Y0 - 16 - 14 * Math.random(); b.h = Math.atan2(b.y1 - b.y0, b.x1 - b.x0); } } else { const u = 1 - max(0, b.t) / b.T, e = ease(u); b.x = b.x0 + (b.x1 - b.x0) * e; b.y = b.y0 + (b.y1 - b.y0) * e; b.z = 80 * sin(PI * u); if (b.t < 0) { b.st = "sol"; b.t = 4 + 9 * Math.random(); b.z = 0; } }
      if (!vis(b.x, b.y, 50)) continue; const fl = b.st === "vol", o = gl.row(1, 1, 0), w = fl ? sin(t * 17 + b.i) * .9 : 1.25; if (o < 0) break; writeRigid(R, o, b.x, b.y, b.z + (fl ? 0 : max(0, sin(t * 5 + b.i)) * (sin(t * .9 + b.i * 2) > .5 ? .8 : 0)), b.h, 1.5, 1.5, 1.5, 3); turnBone(R, o, 1, rig.bird[1], 0, -w, 0, fl ? 1.5 : .8); turnBone(R, o, 2, rig.bird[2], 0, w, 0, fl ? 1.5 : .8); gl.draw("bird", o);
    }
    for (let i = 0; i < 18; i++) { const c = cherry[i % cherry.length], u = (t * .09 + i * .377) % 1, x = c.x + 9 * sin(i * 2.4) + 14 * u, y = c.y + 9 * sin(i * 3.9) + 4 * sin(t + i); if (vis(x, y)) thing("dot", x, y, max(.2, 24 * (1 - u)), t + i, { hex: "#FFB7CE", sx: .09, sy: .05, sz: .03, sh: false, ink: 0 }); }
    const P = H.byId.pedia, o = P ? thing("balloon", P.x + 38, P.y + 30, FL, 1, { nb: 2, hex: "#F4796B" }) : -1; if (o >= 0) turnBone(R, o, 1, rig.balloon[1], .12 * sin(t * .9), .1 * sin(t * .7 + 1));
  };

  /* ---------- La lumière du soir, et ce qui change avec la garde ---------- */
  const JAUNE = [.62, .44, .17];
  const lumiere = () => {
    const k = clamp(night * 1.5, 0, 1), { X1, Y1 } = H;
    for (const [x, y, h] of LAMPS) if (vis(x, y, 40)) {
      const z = floorZ(x, y), o = thing("lamp", x, y, z, h + PI / 2, { nb: 2 }); if (o >= 0) R[o + 229] = .25 + .75 * k; if (k < .02) continue;
      const c = JAUNE.map((v) => v * k), px = x + cos(h) * 5, py = y + sin(h) * 5; gl.pool(px, py, max(z, .05) + .1, 30, 30, 0, c); gl.pool(px, py, max(z, .05) + .1, 13, 13, 0, c.map((v) => v * .5));
    }
    if (k < .02) return; for (const y of [59, 131]) gl.pool(-6, y, 1.35, 26, 17, 0, [.5 * k, .42 * k, .26 * k]);
    for (const v of [...cars, ...vehs]) { const ux = cos(v.h), uy = sin(v.h); if (v.model === "car" || v.vel > 1) gl.pool(v.x + ux * 48, v.y + uy * 48, .12, 32, 15, v.h, [.6 * k, .56 * k, .42 * k], 1); gl.pool(v.x - ux * 24, v.y - uy * 24, .12, 9, 10, 0, [.4 * k, .03 * k, .03 * k]); }
  };
  const gyro = () => { for (const v of vehs) if (v.siren && v.vel > 2) for (const s of [0, 1]) if ((t * 2.6 + s * .5) % 1 < .5) gl.pool(v.x + (s ? 12 : -12) * sin(v.h), v.y - (s ? 12 : -12) * cos(v.h), .14, 26, 26, 0, [.04, .16, .42].map((q) => q * (.45 + .55 * min(1, night * 1.5)))); };
  const situation = () => {
    const { X1, Y1 } = H, P = (n, x, y, h, o) => (vis(x, y, 14) ? thing(n, x, y, floorZ(x, y), h, o) : -1), m = H.byId;
    if (decor === "verglas") {
      P("snowman", 41, Y1 + 24, PI * .75, { hex: "#EF4444", sx: 1.25 }); P("snowman", -20.5, 200, PI * .85, { hex: "#22A6C7" });
      for (let i = 0; i < 70; i++) { const u = (t * (.07 + .03 * h1(i)) + h1(i * 3.3)) % 1, side = i % 5, x = (side < 3 ? -128 + 120 * h1(i * 7.1) : -5 + (X1 + 40) * h1(i * 7.1)) + 6 * sin(t * .7 + i), y = side < 3 ? -60 + 310 * h1(i * 5.3) : side === 3 ? Y1 + 5 + 34 * h1(i * 5.3) : -8 - 40 * h1(i * 5.3); if (vis(x, y, 50)) thing("dot", x, y, 80 * (1 - u), 0, { hex: "#FFFFFF", sx: .09, sh: false, ink: 0, a: min(1, 6 * u, 8 * (1 - u)) }); }
      for (const a of walkers) { const u = (t * .45 + a.seed) % 1, b = a.body; if (u < .5 && !a.off && b.hx != null) thing("dot", b.hx + cos(a.h) * (3 + 6 * u), b.hy + sin(a.h) * (3 + 6 * u), b.hz + 1 + 4 * u, 0, { hex: "#FFFFFF", sx: .1 + .35 * u, a: .5 * (1 - 2 * u), sh: false, ink: 0 }); }
    }
    if (decor === "canicule") for (const [x, y, h] of [[m.hall.x + 45, m.hall.y + 3.4, PI * .34], m.geria && [m.geria.x + 36.6, m.geria.y + 8, PI * .45], m.poste && [m.poste.x + 36.6, m.poste.y + 30, PI * .4]].filter(Boolean)) { const o = P("fan", x, y, h + .5 * sin(t * .5 + x), { nb: 3 }); if (o >= 0) turnBone(R, o, 2, rig.fan[2], 0, t * 17); }
    if (decor === "naissances" && m.mater) for (const [i, c] of ["#FFB3D1", "#A9D8F5", "#FFE08A"].entries()) { const o = P("balloon", m.mater.x + m.mater.w - 3.4 - i * 1.5, m.mater.y + 38 + (i % 2) * 2, i, { nb: 2, hex: c, sx: 1 + .08 * i }); if (o >= 0) turnBone(R, o, 1, rig.balloon[1], .1 * sin(t * .9 + i * 2), .14 * (i - 1) + .08 * sin(t * .7 + i)); }
    if (S.down.asc > now && m.logis) P("cone", m.logis.x + m.logis.m.door, m.logis.y + 49, 0); for (const k in S.down) if (S.down[k] > now && m[k]) for (const s of [-1, 1]) P("cone", m[k].x + m[k].m.door + s * 5.5, m[k].y + 49, 0);
  };

  // Là où la rangée du dessous est ouverte, le couloir ne reçoit pas l'ombre d'un mur.
  const gaps = (m) => { const g = []; for (const q of [H.byId.hall]) if (q.k === m.k && q.row === m.row + 1) { const [a, b] = [q.x + q.m.door - 8.5, q.x + q.m.door + 8.5]; if (b > m.x && a < m.x + m.w && g.length < 4) g.push(a - m.x - 1.5, b - m.x + 1.5); } while (g.length < 4) g.push(0); return g; };
  /* ---------- Une garde, puis une autre ---------- */
  /** Montre une garde. drop : les salles descendent se poser une à une. */
  const load = (sim, { fresh = true } = {}) => {
    S = sim; H = S.H; poserBati(H); folk = new Map(); visages.clear(); decor = S.garde.scenario; gl.snow = decor === "verglas" ? 1 : 0; carts = new Map(); extra = []; vehs = []; called = new Set(); all = []; doors = H.doors; dims = new Map(); mons = H.places.filter((q) => q.mon); quais.clear();
    // À quai : entre le brancard et le lit, plus d'écart que celui des barrières.
    for (const q of H.places) if (q.side && q.bed) { const [x, y] = endOf(q.side), ux = cos(q.h), uy = sin(q.h), l = (q.bed[0] - x) * uy - (q.bed[1] - y) * ux, m = 3.5 + (q.tube != null ? 2.6 : { radio: 3, bloc: 2.8 }[q.kind] || (q.fixed ? 4.6 : 3.5)), k = Math.sign(l) * max(0, abs(l) - m); quais.set(q.side, [uy * k, -ux * k, q.h]); if (q.fixed && q.ward) quais.set(q.pat, [1.8, -.8, S_]); } desks = []; for (const k in mach) delete mach[k]; now = S.now; ready = false;
    for (const m of H.mods) for (const q of m.m.props) if (q.t === "screen" && q.a[3] === "S") desks.push({ x: q.a[0] + m.x, y: q.a[1] + m.y + .42, z: FL + q.a[2] * 10 + 1.65, mod: m, im: H.places.find((z) => z.mod === m && z.tube != null) });
    LAMPS = [[-15, -26, PI], [-15, 111, PI], [-15, 163, PI], [-15, 232, PI], [-118, -30, E], [-118, 62, E], [-118, 160, E], [-118, 256, E], ...[70, 190, 310, 430].filter((x) => x < H.X1 + 20).map((x) => [x, H.Y1 + 17, S_]), ...[110, 250, 390].filter((x) => x < H.X1).map((x) => [x, H.Y0 - 15, N]), ...[40, 150, 260].map((y) => [H.X1 + 16, H.Y0 + y, E])];
    cast(); drop = fresh ? 0 : 9; gl.layout = [{ m: "site", x: 0, y: 0, z: 0 }, ...H.mods.map((m) => ({ m: m.m.id, x: m.x, y: m.y, z: 0, in: true, mod: m, px: m.x, rang: m.row, gap: gaps(m) })), ...H.decor.map((q) => ({ m: q.m, x: q.x, y: q.y, z: 0, in: true, px: q.x, rang: Math.max(0, q.y / 72), gap: q.gap }))];
  };
  /** Les événements du moteur, tels qu'on les voit : à passer à createSim. */
  const on = (k, o) => {
    if (k === "done" && o.p) (o.p.fl ??= {})[o.kind] = 1; if (!S || !lively) return; const p = o?.pt ? o : o?.p, a = p && folk.get(p.id), s = o?.by && folk.get("s" + o.by.id);
    if (k === "begin" && s && DIT[o.kind] && h1(o.id * 3.7) < .42) say(s, DIT[o.kind][Math.floor(h1(o.id) * DIT[o.kind].length)], 2.4); if (k === "coupe" && a) say(a, "Et moi ?", 2.4, "bad"); const un = (l) => l[Math.floor(h1((o.id || 0) * 5.3 + 1) * l.length)]; if (k === "psa" && a) say(a, un(["Je rentre, tant pis.", "J'irai voir ailleurs.", "Trois heures pour rien.", "Je n'en peux plus d'attendre."]), 4, "bad"); if (k === "worse" && a) say(a, un(["Je ne me sens pas bien…", "Ça empire…", "Appelez quelqu'un…", "Je vois flou…"]), 4, "bad"); if (k === "baby" && a) say(a, p.info.seed % 2 < 1 ? "C'est une fille !" : "C'est un garçon !", 5, "good");
    if (k === "amb") { const v = vehs.find((q) => !q.C && q.ev.i === p.info); if (v) { v.C = o.C; o.C.bay = v.bay; } }
  };
  let chatK = 0; const chat = () => {
    const k = Math.floor(t * 2); if (!lively || k === chatK) return; chatK = k; if (h1(k) > .16) return; const l = [...folk.values()].filter((a) => a.p?.on_ && !a.p.act && !a.p.moving && !a.off && a.p.wait > 6 && !(a.bubble && a.bubble.until > t - 9) && a.pose !== "lieOut" && !a.sleeping); if (!l.length) return;
    const a = l[Math.floor(h1(t) * l.length)], u = h1(t * 5), g = GEMIT[a.p.info.motif], q = a.look.kid && h1(t * 7) < .5 ? PETIT : !a.p.done && g && h1(t * 2) < .5 ? g : a.p.wait > 30 ? LONG : a.on ? SURBRANCARD.concat(ATTEND) : ATTEND; say(a, q[Math.floor(u * q.length)], 2.6);
  };
  /** Une image. d : les secondes écoulées ; view.vis(x, y, marge) dit ce qui est à l'écran, view.night l'obscurité, view.rate les minutes par seconde. */
  const frame = (d, view) => {
    dt = d; t += d; cadence = view.rate || .36; drop += d; vis = view.vis; saut = !ready || S.now - now > 3 * d * (view.rate || .36) + .05; now = S.now; night = view.night; dirty = new Set(); for (const q of H.places) if (q.dirty && q.cartOf) dirty.add(q.cartOf);
    for (const ev of S.garde.evs) if (ev.k === "amb" && ev.t - now < 3.1 && ev.t > now - .1 && !called.has(ev)) { called.add(ev); rescue(ev); }
    // Dans l'ordre : ce qui roule, ceux qui poussent, ceux que l'on pousse, puis tous les autres.
    for (const c of S.carts) { let C = carts.get(c.id); if (!C) carts.set(c.id, (C = { h: c.at.h, al: c.pro || c.wheel ? 0 : 1, L: c.wheel ? 1 : 7, R: c.wheel ? 3 : 3.4, pro: c.pro, wheel: c.wheel, wd: 0, jx: 0, jy: 0, c })); if (c.wheel && C.x == null) { const q = folk.get("s" + c.pusher?.id)?.roue; if (q) { C.x = q.x; C.y = q.y; C.h = q.h; C.al = 1; C.wd = q.wd; } } C.bay ??= c.bay; C.pusher = null; }
    for (const [id, C] of carts) { const on_ = !C.c.gone && S.carts.includes(C.c); if (on_) { rolling(C.c, C); if (C.pro) crewOf(C, C.c); } else { C.v = 0; C.rider = null; } C.fin = on_ ? 0 : (C.fin || 0) + d; if (on_ || !C.wheel || C.fin > 1.1) C.al = clamp(C.al + (on_ ? 3 : -3) * d, 0, 1); for (const a of C.crew || []) a.al = C.al; if (!on_ && !C.al) carts.delete(id); }
    for (const s of S.staff) { let a = folk.get("s" + s.id); if (!a) folk.set("s" + s.id, (a = actor("s" + s.id, visage(s), h1(s.seed), { s, role: s.role, nom: s.nom, al: 1 }))); a.rate = view.rate; staffer(s, a); a.act.mal = s.off === "malaise" ? "vertige" : null; if (s.off === "malaise") a.add = ["cernes"]; if (s.off) a.doing = s.off === "malaise" ? "se repose après un malaise" : "a dû s'absenter"; a.al = clamp(a.al + (s.dehors ? -2.5 : 3) * d, 0, 1); }
    const pars = []; for (const p of S.pts) { let a = folk.get(p.id); if (p.gone) continue; if (!a) folk.set(p.id, (a = actor(p.id, lookOf(p.info.seed, { age: p.info.age, f: p.info.f }), h1(p.info.seed), { p, nom: p.nom, al: ready ? 0 : 1 }))); a.rate = view.rate; patient(p, a); a.visit = null; a.al = min(1, a.al + 2.5 * d); if (a.look.kid && !p.old && p.st !== "lit" && p.st !== "bloc") pars.push(parent(p, a)); }
    for (const [k, a] of folk) if (a.p?.gone && (a.al -= 2.5 * d) <= 0) folk.delete(k); for (const a of extra) { a.run(a); a.al = min(1, a.al + 2 * d); } street(); for (const v of vehs) drive(v); vehs = vehs.filter((v) => !v.dead); chat();
    all = [...folk.values(), ...extra, ...pars, ...walkers]; for (const C of carts.values()) if (C.crew) all.push(...C.crew); all = all.filter((a) => a.tx != null && !a.hide); apart(all.filter((a) => a.r), [...carts.values()]);
    // La nuit, les chambres sont dans la pénombre ; on rallume quand un soignant y travaille.
    for (const m of H.mods) { const ward = night > .3 && H.places.some((q) => q.mod === m && q.ward), work = ward && all.some((a) => a.s && a.ty < m.y + 46 && a.ty > m.y && a.tx > m.x && a.tx < m.x + m.w), noir = S.down.info > now && S.down.radio > now && !/^(rea|dechoc|bloc|reveil)/.test(m.id), w = noir ? .55 : ward && !work ? .42 : S.down[m.id] > now ? .16 : 0, c = dims.get(m) || 0; dims.set(m, c + (w - c) * min(1, 3 * d)); }
    for (const q of gl.layout) if (q.px != null) { const u = clamp((drop - .02 * (q.px / 20 + q.rang * 5)) / .55, 0, 1); q.dim = q.mod ? dims.get(q.mod) : 0; q.z = 90 * (1 - u) ** 3; q.hide = u <= 0; }
    ready = true; gl.begin(); if (drop > 1.4) { for (const a of all) person(a); for (const C of carts.values()) cartOf(C, C.c); for (const q of doors) door(q); machines(); screens(); floors(); } for (const v of vehs) vehicle(v); for (const c of cars) vehicle(c); nature(); lumiere(); gyro(); if (drop > 1.4) situation();
  };
  /** Le portrait d'un soignant : la scène vide, un fond à la couleur du métier, la caméra sur le visage. */
  const portrait = (s, px) => {
    const a = folk.get("s" + s.id); if (!a) return null; const X = 700, Y = 700, keep = gl.layout, pr = gl.pr, sn = gl.snow, [vw, vh] = gl.size, body = newBody(), A = { ...a.look, seed: a.seed, cough: 0, hop: 0 }; gl.layout = []; gl.pr = 1; gl.snow = 0; gl.begin();
    animate(body, A, "sit", .4, 0, null); animate(body, A, "idle", .6, 0, null); const o = gl.row(1, 1, 0); pal(o, a.look.pal); writeBody(R, o, body, A, X, Y, 0, PI / 4); for (const m of dress(a.look, {})) gl.draw(m, o, false); gl.draw("mouth", o, false);
    const q = gl.row(1, 0, 0); writeRigid(R, q, X - 9, Y - 9, -20, PI / 4, 8, .1, 8); solid(q, { doc: "#CFE3F7", ide: "#BFEDE4", br: "#C9D8FB", ash: "#FFEDBE" }[s.role]); gl.draw("glow", q, false);
    const k = px / 12.5, z = 10.6 * a.look.scale; gl.render([px, px], { k, ox: px / 2, oy: px / 2 - (X - z) * k }, WHITE); const c = document.createElement("canvas"); c.width = c.height = px; c.getContext("2d").drawImage(gl.canvas, 0, 0); gl.layout = keep; gl.pr = pr; gl.snow = sn; gl.render([vw, vh], { k: 1, ox: 0, oy: 0 }, WHITE); return c;
  };
  return { load, on, frame, portrait, say, get all() { return all; }, actorOf: (q) => folk.get(q.staff ? "s" + q.id : q.id), get t() { return t; }, set lively(v) { lively = v; }, get built() { return drop > 1.4; }, get carts() { return carts; }, get vehs() { return vehs; } };
};
