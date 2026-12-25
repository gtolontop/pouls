// Ce que l'on voit d'une garde. Le moteur (moteur.js) dit où chacun va, ce qu'il fait et depuis quand ; ici on en fait des
// gens : la droite que l'on tient dans les couloirs, la pose, l'objet en main, le brancard que l'on recule, le balai que l'on
// trempe. Rien de ce qui se décide ici ne change la garde : la même partie, revue, se déroule à l'identique.
import { G, setPivots, animate, poser, lacher, newBody, writeBody, writeRigid, writeStick, turnBone, presse } from "../hero/anim.js";
import { rgb, dress, lookOf, passantDe, SIGNS, malDe, repart, teinter } from "../hero/cast.js";
import { motifDe } from "./textes.js";
import { vitals, live } from "../hero/data.js";
import { floorZ, poserBati, FL, endOf } from "./hopital.js";
import { villeDe, createDehors } from "./ville.js";
import { enSaison } from "./flore.js";
import { tempsDe } from "./meteo.js";
import { BRAS, gravVue } from "./moteur.js";
import { AXIS } from "./modules.js";
import { hyp, contourner, buildPath, locate, headAlong, manoeuvre, poseA, capMarche, allure } from "./chemins.js";
import { createFoule, varier } from "./foule.js";
import { meubler } from "./couloirs.js";
import { lignes } from "./murs.js";
import { AFFLUENCES } from "./garde.js";
import { SAISON } from "./textes.js";
import { EVENEMENTS } from "./evenements.js";
import { createRares } from "./rares.js";
import { createHelico } from "./helico.js";
import { braquer } from "./conduite.js";

const N = -Math.PI / 2, S_ = Math.PI / 2, E = 0, O = Math.PI, PI = Math.PI, sin = Math.sin, cos = Math.cos, min = Math.min, max = Math.max, abs = Math.abs;
const clamp = (v, a, b) => max(a, min(b, v)), ease = (u) => { u = clamp(u, 0, 1); return u * u * (3 - 2 * u); }, wrap = (a) => { while (a > PI) a -= 2 * PI; while (a < -PI) a += 2 * PI; return a; };
const h1 = (n) => { const v = sin(n * 127.1 + 311.7) * 43758.5453; return v - Math.floor(v); }, WHITE = [1, 1, 1];

/* ---------- Ce que l'on dit au vol ----------
   Les dialogues sont dans dialogues.js. Ici, un mot isolé quand il n'y en a pas : rien qui annonce un résultat, rien qui s'accorde. */
export const DIT = {
  bilan: ["Je vous pique, ça va aller", "Respirez tranquillement", "Je branche le scope", "Un petit garrot…", "Serrez le poing", "Je prends votre tension", "Gardez le bras bien tendu", "Je reviens avec les tubes", "Je vous installe"],
  exam: ["Où avez-vous mal ?", "Depuis quand ?", "Ça fait mal, là ?", "Inspirez…", "Suivez mon doigt", "Vous prenez des médicaments ?", "Serrez mes mains", "C'est arrivé comment ?", "Et quand j'appuie ici ?", "Bougez les orteils", "Toussez, pour voir"],
  syn: ["J'ai vos résultats", "On fait le point ?", "Je vous explique la suite", "Je vous montre l'image", "Voilà ce que l'on sait"],
  soin: ["C'est bientôt fini", "On ne bouge plus", "Et voilà", "Encore une minute", "Dites-moi si ça gêne", "Regardez ailleurs, si vous préférez"],
  bell: ["Je suis là", "Je vous redresse un peu", "Je vous apporte de l'eau", "Une couverture ?", "Je baisse la lumière"], lit: ["Vous voilà dans votre chambre", "La sonnette est là", "Vos affaires sont dans l'armoire", "Reposez-vous"],
  tri: ["Qu'est-ce qui vous amène ?", "Votre douleur, sur dix ?", "Ça a commencé quand ?", "Je prends vos constantes", "Vous avez votre carte Vitale ?", "On va s'occuper de vous"], consult: ["Racontez-moi", "Et les nuits, ça va ?", "On se revoit dans un mois"],
  plug: ["C'est parti pour la séance", "Installez-vous bien"], unplug: ["C'est terminé !", "Levez-vous doucement", "À la prochaine séance"], spill: ["Attention, ça glisse", "Contournez, s'il vous plaît"], move: ["En route !", "On y va doucement", "Les bras à l'intérieur", "Attention au virage", "Je vous emmène"], back: ["On rentre au box", "Retour au box"], clean: ["Je refais le box", "Deux minutes et c'est prêt"],
  arret: ["Continuez, je prends le relais", "Rien au tracé. On masse", "Toujours là. On continue"], rea: ["Tension ?", "Voie veineuse posée", "Saturation ?", "Je reste à la tête"], nais: ["Poussez !", "Encore un peu !", "Je vois la tête", "Soufflez…"], bloc: ["Voilà son dossier", "On vous transmet"], kine: ["On marche un peu ?", "Tenez les barres"],
};
/** Quand c'est un enfant que l'on soigne : on lui parle, à lui. */
export const DIT_E = { bilan: ["Tu me prêtes ton bras ?", "Ça serre, puis ça relâche", "On y va tout doucement"], exam: ["Montre-moi où ça fait mal", "Respire bien fort", "Je regarde, c'est tout"], soin: ["Encore un tout petit peu", "Et voilà, c'est fini", "Tu tiens bien, bravo"], tri: ["Alors, raconte-moi", "On va regarder ça"], syn: ["Je vous explique tout", "On fait le point ?"], move: ["En route !", "On y va doucement"], back: ["On rentre au box"], bell: ["Je suis là"], lit: ["C'est ton lit, ici"] };
/** Ce que dit le mal, quand on attend : seulement après le tri, quand la fiche le dit aussi. Le 31 et les tout-petits ont peu à dire. */
export const GEMIT = {
  0: ["J'ai entendu craquer", "Elle a doublé de volume", "Je ne peux plus la poser"], 1: ["Ça saigne encore", "Je ne regarde pas"], 2: ["Aïe, mon ventre", "Ça revient par vagues"], 3: ["Ça serre…", "Un poids sur la poitrine"], 4: ["Où sont mes lunettes ?", "J'ai mal partout, là"],
  5: ["J'ai froid…", "J'ai des frissons"], 6: ["Tout tourne", "J'ai vu des étoiles"], 7: ["J'ai du mal… à respirer", "L'air ne rentre pas"], 8: ["Je ne me rappelle plus tout", "J'ai une bosse énorme"], 9: ["Mon poignet…", "Il a une drôle de forme"], 10: ["C'est insupportable", "Je ne tiens pas en place"],
  11: ["La lumière me fait mal", "Oh, ma tête", "Moins de bruit, pitié"], 12: ["J'avale du verre", "Ça brûle, en avalant"], 13: ["Je vais vomir", "J'ai la tête lourde"], 14: ["Mon bras… répond plus", "Les mots… viennent pas"], 16: ["Bloqué net", "Mon dos…", "Je ne peux pas me redresser"], 17: ["Ça brûle encore", "Ça lance dans toute la main"],
  18: ["Ne touchez pas !", "J'ai mal au moindre pas"], 19: ["Et les autres, ça va ?", "J'entends encore le choc"], 20: ["Je ne garde rien", "Encore un haut-le-cœur"], 21: ["Je n'arrive pas à me calmer", "Ça va passer, hein ?"], 22: ["Je n'ai plus de forces", "Tout me fatigue"], 23: ["Ça gratte partout", "Ne pas gratter. Ne pas gratter."], 24: ["Les toilettes, vite", "Ça brûle"], 25: ["Mon cœur s'emballe", "Il saute des battements"],
  26: ["Ça siffle…", "Laissez-moi souffler"], 27: ["Qu'est-ce qui s'est passé ?", "Ma langue me fait mal"], 28: ["J'ai les mains qui tremblent", "Du sucre, vite", "J'ai des sueurs"], 29: ["Ne touchez pas mon bras", "Je le tiens, sinon ça tire"], 30: ["Ça recommence", "Il me faut un mouchoir", "J'appuie, j'appuie"], 31: ["Je le sens encore"],
  33: ["Ça gonfle", "Ça me lance"], 34: ["J'ai le bras engourdi", "Ça picote"], 35: ["J'ai froid", "Je tousse encore"], 36: ["Ma tête…", "L'air frais me manque"], 37: ["J'ai si chaud", "De l'eau, s'il vous plaît"], 40: ["Ça va se voir ?", "Je tiens la compresse"], 41: ["Ça pique dès que je cligne", "La lumière me gêne"],
  42: ["Ça ne passe pas", "Je ne tiens plus"], 43: ["Ça tire dans le mollet", "La jambe est toute gonflée"], 44: ["Je me sens faible", "J'ai la tête vide"], 45: ["J'espère que ça va aller"], 46: ["Ma dent…", "Ça bat jusqu'à l'oreille"], 47: ["Ça bat", "Ne le touchez pas"], 48: ["Ça tourne", "Je ne bouge plus la tête"], 49: ["Aïe, mes côtes", "Doucement, je respire"],
};
const COLERE = ["C'est inadmissible !", "Personne ne me dit rien !", "Je veux voir un médecin !", "On se moque de nous ?", "Et lui, pourquoi il passe ?", "Je ne bouge pas d'ici !"], PIRE = ["Je ne me sens pas bien…", "Ça empire…", "Appelez quelqu'un…", "Je vois flou…", "Ça ne va plus du tout…"];
const ADIEU = ["Merci pour tout", "Merci, vraiment", "Bon courage à vous", "Au revoir !", "Je rentre chez moi", "Vous êtes formidables", "Ouf, enfin dehors", "Bonne garde à tous", "À jamais, j'espère !"], PLATRE = ["Vous me le signez ?", "Au moins, il est joli", "Et pour la douche ?", "Il pèse son poids"], BEQUILLE = ["Ça se conduit comment ?", "Doucement…", "J'ai le coup de main", "Un, deux… et hop"];
export const VERBE = { tri: "trie", bilan: "installe et prélève", exam: "examine", rea: "réanime", syn: "donne ses résultats à", soin: "soigne", move: "emmène", back: "ramène", bloc: "confie au bloc", lit: "installe", bell: "répond à", arret: "réanime", nais: "accouche", plug: "branche", unplug: "débranche", consult: "reçoit", kine: "emmène", clean: "désinfecte", spill: "nettoie le sol" };
/** La même chose, assez court pour l'équipe. */
const BREF = { bilan: "installe", syn: "conseille", clean: "désinfecte", spill: "nettoie" };
export const bref = (T) => `${BREF[T.kind] || VERBE[T.kind]} ${T.p ? T.p.nom : T.place ? T.place.name : "le sol"}`;
export const label = (T) => (T.p ? `${VERBE[T.kind]} ${T.p.nom}` : T.kind === "clean" ? "désinfecte : " + T.place.name : VERBE[T.kind]);

// Ce que fait la main selon la tâche, et où elle en est (de 0 à 1) : [jusqu'à quand, pose, en main].
const GESTES = {
  tri: [[.22, "talk", []], [.4, "exam", ["penlight"]], [.66, "care", ["poire"]], [.8, "listen", ["tablet"]], [1, "write", ["clipboard"]]],
  bilan: [[.2, "care", []], [.34, "exam", []], [.66, "pique", ["syringe"]], [.84, "drip", []], [1, "write", ["clipboard"]]],
  exam: [[.18, "talk", []], [.36, "exam", ["penlight"]], [.62, "ausculte", ["pavillon"]], [.8, "talk", []], [1, "write", ["clipboard"]]],
  syn: [[.3, "read", ["tablet"]], [1, "talk", ["tablet"]]], consult: [[.25, "listen", []], [.4, "exam", ["penlight"]], [.62, "reflexe", ["marteau"]], [.8, "talk", []], [1, "write", ["clipboard"]]],
  lit: [[.4, "care", []], [.65, "drip", []], [1, "talk", []]], bell: [[.35, "listen", []], [.75, "care", []], [1, "talk", []]], plug: [[.25, "talk", []], [.6, "pique", ["syringe"]], [1, "drip", []]], unplug: [[.6, "care", []], [1, "talk", []]],
  nais: [[1, "care", ["gloves"]]], bloc: [[.68, "talk", []], [1, "write", ["clipboard"]]],
};
const SOINS = { 0: "platre", 1: "coud", 4: "coud", 7: "drip", 8: "coud", 9: "platre", 13: "drip", 16: "pique", 17: "care", 18: "platre", 22: "drip", 26: "drip", 28: "drip", 29: "reduit", 35: "drip", 39: "reduit", 40: "coud", 43: "pique", 44: "drip", 47: "coud" };
// Où l'on soigne, l'outil de chaque geste, et les gestes auxquels le patient répond (REAC, anim.js).
const ZONE = { 0: "jambe", 18: "jambe", 43: "jambe", 9: "bras", 39: "bras", 29: "bras", 1: "main", 17: "main", 33: "main", 34: "main", 47: "main", 4: "tete", 8: "tete", 12: "tete", 30: "tete", 31: "tete", 40: "tete", 37: "tete", 41: "tete", 46: "tete", 48: "tete" }, zoneDe = (p) => (p && !p.old ? ZONE[p.info.motif] : null) || null;
const OUTIL = { pique: ["syringe", "gloves"], coud: ["aiguille", "gloves"], platre: ["bandeRoll", "gloves"], ausculte: ["pavillon"], gorgeVoir: ["penlight", "spatule"], reflexe: ["marteau"], insuffle: ["bavu", "gloves"], care: ["gloves"], bande: ["bandeRoll", "gloves"] };
const TIENT = { 30: ["mouchoir", "gloves"], 37: ["ice", "gloves"], 41: ["spray", "gloves"] };      // la mèche, la poche de glace, le lavage d'œil
const REPOND = /^(pique|coud|platre|ausculte|gorgeVoir|reflexe|reduit)$/, TOUCHE = /^(care|inject|exam|cpr|wrap|pique|coud|platre|ausculte|gorgeVoir|reflexe|reduit|insuffle)$/, PRECIS = /^(inject|exam|pique|coud|ausculte|gorgeVoir|reflexe|reduit|insuffle)$/, POSE_FAITE = /^(cast|splint|band|botte|pansement|oeil|collar|ceintureL|sling)/;
const dit = (i) => { try { return motifDe(i); } catch { return ""; } };
const LIBRE = { doc: [["type", []], ["read", ["tablet"]], ["souffleCafe", ["cup"]], ["etireDos", []], ["phoneCall", ["phone"]], ["write", ["clipboard"]], ["gel", []], ["etire", []]], ide: [["type", []], ["write", ["clipboard"]], ["souffleCafe", ["cup"]], ["etireDos", []], ["read", ["tablet"]], ["idle", []], ["gel", []], ["etire", []], ["baille", []]], br: [["cross", []], ["drink", ["cup"]], ["cross", []], ["read", ["phone"]], ["etire", []], ["montre", []]], ash: [["cross", []], ["drink", ["cup"]], ["etireDos", []], ["read", ["phone"]], ["idle", []], ["gel", []], ["montre", []]] };

/* Chacun naît avec toutes ses propriétés, même vides : des objets de même forme se lisent dix fois plus vite que deux cents objets tous différents.
   À zéro, ce qui se compte ; sans valeur, ce dont l'absence veut dire quelque chose. */
class Acteur {
  key; look; seed = 0; body; act; x = 0; y = 0; h = 0; ex = 0; ey = 0; sx = 0; sy = 0; cx = 0; cy = 0; ox = 0; oy = 0; lx = 0; ly = 0; al = 0; rate = 0; moved = 0; r = 0; mx = 0; my = 0; vh = 0; x0 = 0; y0 = 0; u0 = 0; v0 = 0; ax = 0; poids = 0; vt = 0; ri_ = 0; rx_ = 0; coince = 0; ux_ = 0; uy_ = 0; bx = 0; by = 0; lag = 0; dd = 0; dm = 0; rol = 0; lead = 0; pen = 0; duv = undefined; perdu = 0; volte = 0; gs = 0; tk = 0; mem0 = 0; mem1 = 0;
  tx; ty; th; ptx; pty; otx; oty; fx; fy; wx; wy; cap; R_; vit; cp_; turn; give; pose; add; doing; nom; role; s; p; f; own; fond; run; fixed; seen; off; hide; sitting; lying; on; push; prise; tenait; grip; held; face; geste; pas2; pas; sup; gl; zc; bedZ; seatZ; dos; recul; trempe; tape; back; brisk; sol; gown; cover; sleeping; drip; tenu; calme; salon; bubble; echo; regard; signe; mains; dir; rec; gd; gf; gt; piste; mvt; det; arret; adieu; salue; sortie; maux; teint; nait; lit; visit; park; ch; par; par2; porte; mene; bebe; roue; kart; mop; charge; rep; ici; gp; gT; g0; masse; hop; bs; bq; mem; mps; madd; mloin; palf; wl; bou; tour; borde; cel; haut; siege; libre; but; rang; su; tour_; tenu_; w; loc; pr_ = 0; sx_ = 0; sy_ = 0; tenue_; salut; sw; poste; voit; bon; suite; scn; sorte_; gen; force; q; pair; efface; enScene; porte_; tient; sorti; charge_; la; lat; figure; graine; al1; cote; kv; place_; T; du; vm; marche; dehors; attend; bute; c0; ecart; chien; passe; fin; mort; embarque; proche; parle; key_;
}
class Acte { kid; old; scale; head; wear; large; bras; hanche; port; ecart; pas; col; pal; seed; cough = 0; hop = 0; moue = 0; mal; reac; seatZ; bedZ; back; grip; tuck; gaze; bebe; mainsPrises; cote; sp = 0; S = 0; Du = 0; ph = 0; sync; sway; tire; canne; cpr; toward; gros; petit; ado; tenue; trait; veil; enceinte; }
class Chariot {
  x; y; h = 0; al = 0; L = 0; R = 0; v; v0; vm; ve; w; w_; wd = 0; jx = 0; jy = 0; lag; sv; sp; vg; att; tot; force; elan = 0; ecart = 0; biais = 0; dev = 0; mx_ = 0; my_ = 0; ax_; ay_; rev; pro; wheel; c; mv; plan; lagm; rider; pusher; crew; tenu_; par_; pres; bay; rue; sort; pousse; cede; fin; eq; go; trace; last; dernier; dz; pli; dedans; av; veh; rentre; fait; px_; bl; ba; bk; rl; pot; pied; pf; rvT; rvM; rvL; revu; vu_; tenu; helico; bout; repos; cu = 1; su = 0;
}
const chariot = (o) => Object.assign(new Chariot(), o);

export const createVue = (gl) => {
  setPivots(gl.lib); const R = gl.rows, rig = gl.lib.rigs;
  let S = null, H = null, folk = new Map(), carts = new Map(), extra = [], choses = [], doors = [], vehs = [], called = new Set(), t = 0, tr = 0, dt = 0, now = 0, night = 0, vis = () => true, dims = new Map(), drop = 9, lively = true, ready = false, all = [], dirty = new Set(), desks = [], mons = [], quais = new Map(), saut = true;
  let demandes = []; let ech = 0, echT = 0, dense = false, montres = 0, mobiles = []; let pars = [], cadence = .36, VILLE = null, dehors = null; const mach = {}, perfs = new Map(); let decor = "";

  /* ---------- Un corps qui suit sa cible ---------- */
  const actor = (key, look, seed, o = {}) => { const a = new Acteur(); a.key = key; a.look = look; a.seed = seed; a.body = newBody(); a.act = Object.assign(new Acte(), look); a.act.seed = seed; a.h = S_; a.rate = .36; a.r = look.kid ? 1.9 : 2.4; return Object.assign(a, o); };
  // Une bulle dure le temps de la lire : son horloge (tr) est celle du joueur, pas celle de la garde, que l'on accélère ou que l'on arrête.
  const say = (a, text, secs = 2.6, kind = "") => { a.bubble = { text, t0: tr, until: tr + secs, kind, a: 0 }; };
  /** Un mot au vol, quand aucun dialogue ne se joue. parole (partie.js) choisit : jamais deux fois le même, jamais sur quelqu'un déjà en conversation. */
  let parole = (a, l) => l[Math.floor(h1(tr + a.seed) * l.length)]; const murmure = (a, l, secs = 2.4, kind = "") => { const s = a && l?.length && parole(a, l); if (s) say(a, s, secs, kind); return !!s; };
  /** Place quelqu'un. Si la cible saute (un ordre l'a arrêté en route), le corps la rejoint en douceur. */
  const place = (a, x, y, h, v = 0) => {
    if (a.tx == null) { a.ex = a.ey = 0; a.h = h; } else { const jx = x - a.tx, jy = y - a.ty, j = hyp(jx, jy); if (j > .8 + v * 2.2 * dt) { if (j > 60) { a.al = 0; a.ex = a.ey = 0; a.h = h; } else { a.ex -= jx; a.ey -= jy; } } }
    a.tx = x; a.ty = y; a.th = h;
  };
  let k3_ = 1, k55 = 1; const settle = (a) => {
    // Un figurant posé, arrivé, tourné du bon côté : rien ne change, on s'épargne le calcul.
    if (a.fond && a.fixed && a.seen && abs(a.ex) + abs(a.ey) + abs(a.sx) + abs(a.sy) + abs(a.ox - a.lx) + abs(a.oy - a.ly) + abs(a.cx) + abs(a.cy) < .004 && a.tx === a.ptx && a.ty === a.pty && a.th === a.h && !a.vh) { a.mx = a.my = a.moved = 0; return; } a.ptx = a.tx; a.pty = a.ty;
    { const k = k3_; a.cx *= k; a.cy *= k; if (abs(a.cx) + abs(a.cy) < .01) a.cx = a.cy = 0; } const le = hyp(a.ex, a.ey), k = le > 4 ? max(k55, 1 - 26 * dt / le) : k55; a.ex *= k; a.ey *= k;
    // Un pas de côté (vers le chevet, vers le scope) se marche, il ne glisse pas.
    const gx = a.ox - a.lx, gy = a.oy - a.ly, lg = hyp(gx, gy), kl = lg > .01 ? min(1, 7 * dt, 13 * dt / lg) : 1; a.lx += gx * kl; a.ly += gy * kl; a.pas2 = lg > (a.pas2 ? .5 : 1.4); if (a.pas2 && lg > 3) a.th = Math.atan2(gy, gx); const px = a.x, py = a.y; a.x = a.tx + a.ex + a.sx + a.lx + a.cx; a.y = a.ty + a.ey + a.sy + a.ly + a.cy;
    // Un cap se prend en douceur : on accélère le tour, on le freine, sans jamais dépasser.
    const w = a.turn || 6.5, r = a.turn ? 17 : 11, vh = a.vh || 0; a.vh = clamp((vh + r * r * wrap(a.th - a.h) * dt) / (1 + 2 * r * dt + r * r * dt * dt), -w, w); a.h = wrap(a.h + a.vh * dt); if (a.fond && a.fixed && abs(a.vh) < .002 && abs(wrap(a.th - a.h)) < .002) { a.h = a.th; a.vh = 0; } a.mx = a.x - px; a.my = a.y - py; a.moved = a.seen ? hyp(a.x - px, a.y - py) : 0; if (a.moved > 14) a.moved = 0; a.seen = true;
  };
  let chambres = new Set(); const inHall = (x, y) => H.hall(x, y);
  /* Personne ne traverse personne : une fois chacun à sa place, on défait ce qui se touche encore. Les corps, les brancards, les meubles
     des couloirs. Qui est assis, qui soigne, qui pousse ne bouge pas ; les autres font le pas de côté. */
  let assis_ = [];
  /** La place que prend quelqu'un : sa tête, ce qu'il a de plus large. Deux corps se touchent quand leurs centres sont à la somme de ces deux rayons. */
  const rayon = (a) => (a.R_ ??= 2.34 * (a.look.head ?? 1.07) * (a.look.scale ?? 1.15)), profil = (a) => rayon(a) * (1 - .5 * clamp((a.coince || 0) - .8, 0, 1)), ecart = (a, b) => (a.pr_ + b.pr_) * (a.par === b || b.par === a ? .92 : .96), PRES_ = 7.2;
  /* Les murs, les vrais (murs.js), rangés par cases de 24 : chaque pan plein entre deux portes. */
  let pans_ = null, pansH = null, panK = NaN, panL = [], blocs_ = null; const RIEN = [], pansPres = (x, y) => {
    if (pansH !== H) { pansH = H; panK = NaN; pans_ = new Map(); for (const { ax, f, a, b, trous } of lignes(H)) { let u = a - .9; const put = (v) => { if (v <= u) return; const w = { x: ax === "x", f, u, v }; for (let k = Math.floor((u - 8) / 24); k <= Math.floor((v + 8) / 24); k++) for (let q = Math.floor((f - 8) / 24); q <= Math.floor((f + 8) / 24); q++) { const c = w.x ? k * 4096 + q : q * 4096 + k; (pans_.get(c) || pans_.set(c, []).get(c)).push(w); } }; for (const [c, w] of [...trous].sort((p, q) => p[0] - q[0])) { put(c - w / 2); u = c + w / 2; } put(b + .9); }
      const h = H.byId.hall; for (const x of [14, 24]) { const [f, u] = h.glo(x, 29.6), w = { x: false, f, u, v: u + 13.8 }; for (let k = Math.floor((u - 8) / 24); k <= Math.floor((w.v + 8) / 24); k++) for (let q = Math.floor((f - 8) / 24); q <= Math.floor((f + 8) / 24); q++) { const c = q * 4096 + k; (pans_.get(c) || pans_.set(c, []).get(c)).push(w); } } }      // les cordons de la file
    const k = Math.floor(x / 24) * 4096 + Math.floor(y / 24); if (k !== panK) { panK = k; panL = pans_.get(k) || RIEN; } return panL;
  };
  /** Les meubles des couloirs qui peuvent toucher un corps en (x, y), rangés par cases de 24 eux aussi. */
  const blocsPres = (x, y) => { const F = H.couloirs.blocs; if (blocs_?.F !== F) { blocs_ = { F, m: new Map() }; for (const b of F) { const X = b.R + 8 + (b.v ? 0 : b.L), Y = b.R + 8 + (b.v ? b.L : 0); for (let i = Math.floor((b.x - X) / 24); i <= Math.floor((b.x + X) / 24); i++) for (let j = Math.floor((b.y - Y) / 24); j <= Math.floor((b.y + Y) / 24); j++) { const k = i * 4096 + j, l = blocs_.m.get(k); if (l) l.push(b); else blocs_.m.set(k, [b]); } } } return blocs_.m.get(Math.floor(x / 24) * 4096 + Math.floor(y / 24)) || RIEN; };
  /** Un corps ne traverse pas un mur et ne s'y enfonce pas : le point permis le plus proche de (X, Y) pour qui vient de (x0, y0), rendu dans dX et dY. */
  let dX = 0, dY = 0;
  const dehors_ = (a, X, Y, x0 = a.x0, y0 = a.y0) => {
    const r = rayon(a) * (a.fixed ? .84 : .94), L = pansPres(x0, y0);
    for (const w of L) { const p0 = w.x ? x0 : y0, q0 = (w.x ? y0 : x0) - w.f, p = w.x ? X : Y, q = (w.x ? Y : X) - w.f; if (q0 * q >= 0 || !q0) continue; const c = p0 + (p - p0) * q0 / (q0 - q); if (c < w.u || c > w.v) continue; const z = w.f + Math.sign(q0) * (.9 + r); if (w.x) Y = z; else X = z; }
    for (let n = 0; n < 3; n++) { let ok = true; for (const w of L) { const p = w.x ? X : Y, q = (w.x ? Y : X) - w.f, dp = p < w.u ? p - w.u : p > w.v ? p - w.v : 0, dq = abs(q) > .9 ? q - Math.sign(q) * .9 : 0; if (abs(dp) >= r || abs(dq) >= r) continue; const d = hyp(dp, dq); if (d >= r - .001) continue; ok = false;
      if (d < .05) { const k = ((w.x ? y0 : x0) - w.f || 1) < 0 ? -1 : 1; if (w.x) Y = w.f + k * (.9 + r); else X = w.f + k * (.9 + r); } else { const e = r / d; const np = dp ? (dp < 0 ? w.u : w.v) + dp * e : p, nq = w.f + (dq ? Math.sign(q) * .9 + dq * e : q); if (w.x) { X = np; Y = nq; } else { X = nq; Y = np; } } } if (ok) break; }
    dX = X; dY = Y;
  };
  const mur = (a, x, y, x0, y0) => { dehors_(a, x, y, x0, y0); return hyp(dX - x, dY - y); };
  /** Rien entre deux points ? */
  const voit = (x0, y0, x1, y1) => { const n = Math.ceil(hyp(x1 - x0, y1 - y0) / 7) || 1; for (let i = 0; i < n; i++) { const a = x0 + (x1 - x0) * i / n, b = y0 + (y1 - y0) * i / n, c = x0 + (x1 - x0) * (i + 1) / n, d = y0 + (y1 - y0) * (i + 1) / n; for (const w of pansPres(a, b)) { const p = w.x ? a : b, q = (w.x ? b : a) - w.f, P = w.x ? c : d, Q = (w.x ? d : c) - w.f; if (q * Q > 0 || q === Q) continue; const z = p + (P - p) * q / (q - Q); if (z > w.u - 2 && z < w.v + 2) return false; } } return true; };
  /* Un mur entre lui et sa place : il cherche son chemin, par les portes. Un quadrillage de 2,5 autour des deux points, en largeur d'abord. */
  const MAILLE = 2.5; let libreH = null, libre_ = null; const libre = (i, j) => { if (libreH !== H) { libreH = H; libre_ = new Map(); } const k = i * 8192 + j; let v = libre_.get(k); if (v == null) { const x = i * MAILLE, y = j * MAILLE; v = true; for (const w of pansPres(x, y)) { const p = w.x ? x : y, q = abs((w.x ? y : x) - w.f), e = max(w.u - p, p - w.v, 0); if (hyp(e, max(0, q - .9)) < 2.5) { v = false; break; } } libre_.set(k, v); } return v; };
  const chemin = (x0, y0, x1, y1) => {
    const M = 34, i0 = Math.floor((min(x0, x1) - M) / MAILLE), j0 = Math.floor((min(y0, y1) - M) / MAILLE), W = Math.ceil((abs(x1 - x0) + 2 * M) / MAILLE) + 1, h = Math.ceil((abs(y1 - y0) + 2 * M) / MAILLE) + 1; if (W * h > 26000) return null;
    const pres = (x, y) => { let b = 1e9, k = -1; const I = Math.round(x / MAILLE) - i0, J = Math.round(y / MAILLE) - j0; for (let u = -3; u <= 3; u++) for (let v = -3; v <= 3; v++) { const i = I + u, j = J + v; if (i < 0 || j < 0 || i >= W || j >= h || !libre(i + i0, j + j0)) continue; const X = (i + i0) * MAILLE, Y = (j + j0) * MAILLE, d = hyp(X - x, Y - y); if (d < b && voit(x, y, X, Y)) { b = d; k = j * W + i; } } return k; };
    const A = pres(x1, y1), B = pres(x0, y0); if (A < 0 || B < 0) return null; const de = new Int32Array(W * h).fill(-1), Q = [A]; de[A] = A; for (let n = 0; n < Q.length && de[B] < 0; n++) { const c = Q[n], i = c % W, j = (c - i) / W; for (const [u, v] of [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]]) { const x = i + u, y = j + v, k = y * W + x; if (x < 0 || y < 0 || x >= W || y >= h || de[k] >= 0 || !libre(x + i0, y + j0) || (u && v && (!libre(x + i0, j + j0) || !libre(i + i0, y + j0)))) continue; de[k] = c; Q.push(k); } }
    if (de[B] < 0) return null; const l = []; for (let k = B; ; k = de[k]) { l.push([(k % W + i0) * MAILLE, (Math.floor(k / W) + j0) * MAILLE]); if (k === A) break; } l.push([x1, y1]); return l;
  };
  /** Il a pris du retard sur sa place : où poser le pied maintenant. */
  const rattraper = (a) => {
    const X = a.tx + a.ex + a.sx + a.lx, Y = a.ty + a.ey + a.sy + a.ly, D = hyp(X - a.fx, Y - a.fy), v = a.otx == null || !dt ? 0 : min(60, hyp(a.tx - a.otx, a.ty - a.oty) / dt); a.perdu = D > 16 ? (a.perdu || 0) + dt : 0;
    if (D > 90 || a.perdu > 4) { a.perdu = 0; a.al = 0; a.cx = a.cy = 0; a.x = X; a.y = Y; a.fx = a.fy = null; a.det = null; return; }      // perdu pour de bon : il s'efface, et reparaît à sa place
    if (D < 3 || voit(a.fx, a.fy, X, Y)) { a.det = null; return; } let d = a.det; if (!d || t - d.t > .7 || hyp(d.X - X, d.Y - Y) > 7) { const l = chemin(a.fx, a.fy, X, Y); d = a.det = { t: t + h1(a.seed + t) * .2, X, Y, l }; } if (!d.l) return;
    let k = 0; for (let i = min(d.l.length - 1, 14); i > 0; i--) if (voit(a.fx, a.fy, ...d.l[i])) { k = i; break; } const [x, y] = d.l[k], e = hyp(x - a.fx, y - a.fy) || 1, p = min(e, (v + min(18, 6 + D)) * dt); a.x = a.fx + (x - a.fx) / e * p; a.y = a.fy + (y - a.fy) / e * p; a.cx = a.x - X; a.cy = a.y - Y; a.th = Math.atan2(y - a.fy, x - a.fx); if (!a.sitting) { a.fixed = false; if (!/^(walk|court|canne|cloche|porter|petit|crutch|boite)/.test(a.pose)) a.pose = "walk"; }
  };
  /** Les bureaux, les comptoirs, les tables de radio, avec la marge d'une épaule : [x0, y0, x1, y1]. */
  let tablesH = null, tables_ = []; const tables = () => { if (tablesH !== H) { tablesH = H; tables_ = []; for (const m of H.mods) for (const { t, a } of m.m.props) { const [w, d] = t === "xray" ? [6, 24] : /^(desk|counter)$/.test(t) ? [a[2], a[3]] : []; if (!w) continue; const [x, y] = m.glo(a[0], a[1]), [X, Y] = m.glo(a[0] + w, a[1] + d); tables_.push([min(x, X) - 1.4, min(y, Y) - 1.4, max(x, X) + 1.4, max(y, Y) + 1.4]); } } return tables_; };
  /** Ce que balaie un brancard : gA la demi-longueur, gG la demi-largeur, gZ le décalage vers les pieds. En roulant, on lui fait place avant qu'il n'arrive. */
  let gA = 0, gG = 0, gZ = 0; const sien = (C, a) => C.pusher === a || C.crew?.[0] === a, gabarit = (C, a) => { const e = a.prise || a.poids < .1 ? 1.4 : .88 * rayon(a); if (C.wheel) { gA = 2.6 + e; gG = 2.4 + e; gZ = 0; return; } const v = C.v > 1 && !C.crew?.includes(a) ? min(11, .6 * C.v) : 0; gA = 9.4 + e + v / 2; gG = 3 + e * .82; /* de côté, on efface l'épaule */ gZ = C.rev ? v / 2 : -v / 2; };
  let X_ = new Float64Array(400), Y_ = new Float64Array(400), X0_ = new Float64Array(400), B_ = new Uint8Array(400), B2_ = new Uint8Array(400), FIN_ = new Int32Array(400);      // où est chacun, serré en mémoire pour comparer vite
  const demeler = () => {
    const L = all.filter((a) => !a.lying && !a.porte && a.al > .3), M = [...carts.values()].filter((C) => C.x != null && C.al > .3), F = H.couloirs.blocs, lim = 45 * dt; assis_ = L.filter((a) => a.sitting && !a.on && inHall(a.x, a.y));
    for (const a of L) if (a.sitting && !a.on && !a.pas && a.seen && !saut && hyp(a.cx + a.ex + a.sx, a.cy + a.ey + a.sy) > 2.4) { a.sitting = a.fixed = false; a.pose = "walk"; a.th = Math.atan2(-a.cy - a.ey - a.sy, -a.cx - a.ex - a.sx); }      // retenu en route : il finit de venir à son siège, debout
    for (const a of L) { a.x0 = a.x; a.y0 = a.y; a.poids = a.sitting && a.pas && a.moved > .05 && !a.on ? .4 : a.sitting || a.on || a.push ? 0 : a.prise ? .06 : a.par ? .5 : a.fixed ? (a.fond ? .6 : a.s ? .2 : .35) : 1; } for (const C of M) { if (C.pusher) C.pusher.poids = 0; for (const [i, a] of (C.crew || []).entries()) a.poids = i && !C.c?.helico ? .7 : 0; } for (const C of foule.ranges) M.push(C); for (const C of M) { C.cu = cos(C.h); C.su = sin(C.h); } for (const a of L) a.pr_ = profil(a);
    for (const a of L) { if (a.poids && a.fx != null && a.seen && !saut && !a.pas) rattraper(a); a.vt = a.otx == null || !dt ? 0 : min(60, hyp(a.tx - a.otx, a.ty - a.oty) / dt); a.otx = a.tx; a.oty = a.ty; } for (const a of L) { a.u0 = a.x; a.v0 = a.y; a.x0 = a.fx != null && !saut ? a.fx : a.x; a.y0 = a.fy != null && !saut ? a.fy : a.y; }
    L.sort((a, b) => a.x - b.x); for (let i = 0; i < L.length; i++) { L[i].ri_ = i; L[i].rx_ = L[i].x; }
    for (const a of L) if (a.poids && !a.fixed && !a.pas && !a.sitting) for (const q of tables()) { const x = min(a.x - q[0], q[2] - a.x), y = min(a.y - q[1], q[3] - a.y); if (x <= 0 || y <= 0) continue; if (x < y) a.x += a.x - q[0] < q[2] - a.x ? -x : x; else a.y += a.y - q[1] < q[3] - a.y ? -y : y; }      // on ne coupe pas à travers un bureau
    const nL = L.length; if (nL > X_.length) { X_ = new Float64Array(2 * nL); Y_ = new Float64Array(2 * nL); X0_ = new Float64Array(2 * nL); B_ = new Uint8Array(2 * nL); B2_ = new Uint8Array(2 * nL); FIN_ = new Int32Array(2 * nL); }
    const ranger = () => { for (let i = 0; i < nL; i++) { X_[i] = L[i].x; Y_[i] = L[i].y; } };
    for (let n = 0; n < 6; n++) { let bouge = false;
      ranger(); if (!n) for (let i = 0; i < nL; i++) { X0_[i] = L[i].x0; B_[i] = B2_[i] = 1; }
      if (!n) for (let i = 0, j; i < nL; i++) { for (j = i + 1; j < nL && X0_[j] - X0_[i] <= PRES_ + 5; j++); FIN_[i] = j; }
      // Deux qui n'ont pas bougé depuis le tour d'avant ne se gênent pas plus maintenant : on ne regarde que les paires où l'un des deux a bougé (B_).
      for (let i = 0; i < nL; i++) { B_[i] = B2_[i]; B2_[i] = 0; }
      for (let i = 0; i < nL; i++) { const a = L[i], fin = FIN_[i]; for (let j = i + 1; j < fin; j++) { if (!B_[i] && !B_[j]) continue; const dx = X_[j] - X_[i]; if (dx >= PRES_ || dx <= -PRES_) continue; const dy = Y_[j] - Y_[i]; if (dy >= PRES_ || dy <= -PRES_) continue; const b = L[j], d = hyp(dx, dy), w = a.poids + b.poids, E_ = ecart(a, b); if (d >= E_ || !w) continue; const g = a.seed * 9 + b.seed * 5, ux = d > .05 ? dx / d : cos(g), uy = d > .05 ? dy / d : sin(g), e = (E_ - d) / w; a.x -= ux * e * a.poids; a.y -= uy * e * a.poids; b.x += ux * e * b.poids; b.y += uy * e * b.poids; X_[i] = a.x; Y_[i] = a.y; X_[j] = b.x; Y_[j] = b.y; B_[i] = B_[j] = B2_[i] = B2_[j] = 1; bouge = true; } }
      for (const a of L) { if (!a.poids || (n && a.x === a.sx_ && a.y === a.sy_)) continue; /* rien ne le gênait là, et il n'en a pas bougé */ const xa = a.x, ya = a.y; let touche = false; for (const C of M) { const rx = a.x - C.x, ry = a.y - C.y; if (abs(rx) > 22 || abs(ry) > 22 || sien(C, a)) continue; gabarit(C, a); const ux = C.cu, uy = C.su, f = rx * ux + ry * uy, g = rx * uy - ry * ux, A = gA, G = gG, z0 = gZ, pf = A - abs(f - z0), pg = G - abs(g); if (pf <= 0 || pg <= 0) continue; touche = true;
        // Il roule sur lui : on se range contre le mur, du côté où il y a la place, plutôt que de marcher devant.
        if (C.v > 1 && !C.wheel && pg >= pf + 1.5) { let la = null; for (const k of g < 0 ? [-1, 1] : [1, -1]) { const s = k * (G - k * g), x = a.x + uy * s, y = a.y - ux * s; if (mur(a, x, y, a.x, a.y) < .5) { la = [x, y]; break; } } if (la) { [a.x, a.y] = la; continue; } }
        if (pg < pf + 1.5) { const g0 = (a.u0 - a.cx - C.x) * uy - (a.v0 - a.cy - C.y) * ux, k = abs(g0) > G * .8 && abs(g0) < 14 ? Math.sign(g0) : g < 0 ? -1 : 1, s = k * (G - k * g); a.x += uy * s; a.y -= ux * s; } else { const s = (f < z0 ? -1 : 1) * pf; a.x += ux * s; a.y += uy * s; } }
        if (blocsPres(a.x, a.y).length) for (const b of F) { const du = max(abs(b.v ? a.y - b.y : a.x - b.x) - b.L, 0), dv = b.v ? b.x - a.x : a.y - b.y, r = b.R + .72 * rayon(a); if (du < r && abs(dv) < r) { if (b.v) a.x = b.x + (b.v > 1 ? -r : r); else a.y = b.y - r; touche = true; } }
        dehors_(a, a.x, a.y); a.x = dX; a.y = dY; if (touche) bouge = true; const calme = !touche && xa === a.x && ya === a.y; if (!calme) B2_[a.ri_] = 1; a.sx_ = calme ? xa : NaN; a.sy_ = ya; }
      if (!bouge) break; }
    // Ce qui se touche encore est coincé entre deux choses : on lui cherche la place libre la plus proche, tout autour.
    // Avec x0, y0 : d'où l'on part. Un pas qui desserre une étreinte est permis, un pas qui la resserre ne l'est pas.
    // L est rangé d'ouest en est (rx_ : où il était au rangement) : on ne lit que la tranche où un voisin peut être.
    let ecart_ = 0; const pres_ = [], M_ = []; const etendue = (m) => { ecart_ = 0; ranger(); for (let i = 0; i < nL; i++) { X0_[i] = L[i].rx_; ecart_ = max(ecart_, abs(X_[i] - X0_[i])); } ecart_ = 32 + 2 * (ecart_ + m); };      // ici X0_ : où il était au rangement
    const voisinage = (a) => { pres_.length = M_.length = 0; const i = a.ri_, R = 56 + max(abs(a.x - a.u0), abs(a.y - a.v0)); for (const C of M) if (abs(C.x - a.x) < R && abs(C.y - a.y) < R && !sien(C, a)) M_.push(C); /* heurte ne regarde jamais plus loin */ const x = a.x, y = a.y, r = X0_[i]; for (let j = i - 1; j >= 0 && r - X0_[j] < ecart_; j--) if (abs(X_[j] - x) < 32 && abs(Y_[j] - y) < 32) pres_.push(L[j]); for (let j = i + 1; j < nL && X0_[j] - r < ecart_; j++) if (abs(X_[j] - x) < 32 && abs(Y_[j] - y) < 32) pres_.push(L[j]); };
    const dansBr = (a, C, x, y) => { const rx = x - C.x, ry = y - C.y; if (abs(rx) > 28 || abs(ry) > 28) return 0; const ux = C.cu, uy = C.su; gabarit(C, a); return min(gA - .1 - abs(rx * ux + ry * uy - gZ), gG - .1 - abs(rx * uy - ry * ux)); }, dansBloc = (a, b, x, y) => { const du = max(abs(b.v ? y - b.y : x - b.x) - b.L, 0), dv = abs(b.v ? b.x - x : y - b.y); return b.R + .72 * rayon(a) - .1 - max(du, dv); };
    const heurte = (a, x, y, e = 0, x0 = null, y0 = 0) => {
      const de = x0 != null, w = mur(a, x, y, de ? x0 : a.x0, de ? y0 : a.y0); if (w > .03 && (!de || w > mur(a, x0, y0, x0, y0) - .001)) return true;
      for (const b of pres_) { const E_ = ecart(a, b) - .08 + e; if (abs(b.x - x) >= E_ || abs(b.y - y) >= E_) continue; const d = hyp(b.x - x, b.y - y); if (d < E_ && !(de && d >= hyp(b.x - x0, b.y - y0) - .001)) return true; }
      for (const C of M_) { const p = dansBr(a, C, x, y); if (p > 0 && !(de && p <= dansBr(a, C, x0, y0) + .001)) return true; }
      for (const b of blocsPres(x, y)) { if (abs(b.x - x) > 20 || abs(b.y - y) > 20) continue; const p = dansBloc(a, b, x, y); if (p > 0 && !(de && p <= dansBloc(a, b, x0, y0) + .001)) return true; } return false;
    };
    etendue(20); for (const a of L) { if (!a.poids) continue; voisinage(a); if (!heurte(a, a.x, a.y)) continue; const px = a.u0, py = a.v0; let ok = null; for (let r = .7; r < 19 && !ok; r += .7) { const n = r < 3 ? 12 : 20; let b = 1e9; for (let i = 0; i < n; i++) { const g = 2 * PI * i / n + r, x = px + cos(g) * r, y = py + sin(g) * r; if (heurte(a, x, y, .04)) continue; const d = hyp(x - a.x, y - a.y); if (d < b) { b = d; ok = [x, y]; } } } if (ok) { [a.x, a.y] = ok; X_[a.ri_] = a.x; Y_[a.ri_] = a.y; } }
    /* Où chacun voudrait être est réglé ; reste à y aller sans toucher personne en route. On repart de l'image d'avant, où rien ne se touchait,
       et chacun fait son pas à son tour : tout droit si c'est libre, sinon en longeant l'obstacle, toujours du même côté. */
    const V = []; for (const a of L) if (a.poids) { const d = a.fx == null || saut || !a.seen ? 99 : hyp(a.x - a.fx, a.y - a.fy); if (d < 26) { V.push([a, a.x, a.y, d]); a.x = a.fx; a.y = a.fy; } }
    // On ne piétine pas d'avant en arrière : qui devrait rebrousser chemin s'arrête d'abord, et ne repart en arrière que si cela dure.
    const pose_ = (a, px, py) => { const x = a.x - px, y = a.y - py, l = hyp(x, y); if (l < .02) return; if (a.wx != null && l < 2.5 && x * a.wx + y * a.wy < -.2 * l) { a.volte = (a.volte || 0) + dt; if (a.volte < .22) { a.x = px; a.y = py; return; } } a.volte = 0; a.wx = x / l; a.wy = y / l; };
    // Quelqu'un en travers dans moins d'une demi-seconde : on ralentit avant, au lieu de s'arrêter contre lui.
    const freine = (a, X, Y) => { const v = hyp(a.ux_ || 0, a.uy_ || 0); if (v < 13 || !dt) return 99; let l = 99; const ux = a.ux_ / v, uy = a.uy_ / v; for (const b of pres_) { const rx = b.x - a.x, ry = b.y - a.y, f = rx * ux + ry * uy, E_ = ecart(a, b); if (f <= 0 || f > 26) continue; const g = abs(rx * uy - ry * ux); if (g >= E_ - .3) continue; const vb = (b.ux_ || 0) * ux + (b.uy_ || 0) * uy, D = f - Math.sqrt(E_ * E_ - g * g); if (vb < v - 4) l = min(l, max(9, max(0, vb) + Math.sqrt(170 * max(0, D)))); }
      for (const u of [.1, .2]) { const x = a.x + a.ux_ * u, y = a.y + a.uy_ * u; if (mur(a, x, y, a.x, a.y) > .6 || blocsPres(x, y).some((b) => abs(b.x - x) < 20 && abs(b.y - y) < 20 && dansBloc(a, b, x, y) > .3)) { l = min(l, max(9, v * (u + .1) * 2.2)); break; } }
      for (const C of M_) { if (C.wheel || abs(C.x - a.x) > 30 || abs(C.y - a.y) > 30 || dansBr(a, C, a.x, a.y) > 0) continue; for (const u of [.1, .2, .3]) if (dansBr(a, C, a.x + (a.ux_ - C.mx_) * u, a.y + (a.uy_ - C.my_) * u) > 0) { l = min(l, max(8, v * (u + .1) * 2)); break; } } return l; };
    for (const C of M) { const l = C.ax_ == null || !dt ? 99 : hyp(C.x - C.ax_, C.y - C.ay_) / dt; C.mx_ = l < 60 ? (C.x - C.ax_) / dt : 0; C.my_ = l < 60 ? (C.y - C.ay_) / dt : 0; C.ax_ = C.x; C.ay_ = C.y; }
    etendue(12); let der = null; for (const [a, X, Y, d] of V) { if (der) { X_[der.ri_] = der.x; Y_[der.ri_] = der.y; } der = a; voisinage(a);
      // Le plus grand pas d'une image : celui de quelqu'un qui presse le pas, jamais un bond. Et l'élan se prend et se perd en deux ou trois images.
      const pas = min(50, max(22, 1.35 * (a.vt || 0) + 9), freine(a, X, Y)) * dt, px = a.x, py = a.y, k = d > pas ? pas / d : 1, x = px + (X - px) * k, y = py + (Y - py) * k, elan_ = () => { { /* on ne repart pas d'un bond */ const l0 = hyp(a.ux_ || 0, a.uy_ || 0) * dt + 170 * dt * dt, X_ = a.x - px, Y_ = a.y - py, l = hyp(X_, Y_); for (const k of [1, 2, 4]) { if (l <= l0 * k) break; const x = px + X_ * l0 * k / l, y = py + Y_ * l0 * k / l; if (!heurte(a, x, y, 0, px, py)) { a.x = x; a.y = y; break; } } } const m = 170 * dt * dt, wx = (a.ux_ || 0) * dt, wy = (a.uy_ || 0) * dt, ex = a.x - px - wx, ey = a.y - py - wy, l = hyp(ex, ey); if (l <= m) return; const qx = px + wx + ex * m / l, qy = py + wy + ey * m / l; if (!heurte(a, qx, qy, 0, px, py)) { a.x = qx; a.y = qy; } };
      if (!heurte(a, x, y, 0, px, py)) { a.x = x; a.y = y; if (k === 1) a.bx = a.by = 0; pose_(a, px, py); elan_(); continue; }
      const va = !heurte(a, X, Y), pris = heurte(a, px, py); let b = va && !pris && d > 1 ? d : 1e9, ok = null;
      for (const r of pris ? [pas, 2, 3.5, 5.5, 8, 11] : [pas, pas * .6, pas * .3]) { for (let i = 0; i < 16; i++) { const g = PI * i / 8 + a.seed, u = cos(g), v = sin(g), qx = px + u * r, qy = py + v * r; if (heurte(a, qx, qy, 0, px, py)) continue; const c = hyp(qx - X, qy - Y) - (va ? r * (a.bx || a.by ? .9 * (u * a.bx + v * a.by) : .5) : 0); if (c < b) { b = c; ok = [u, v]; } } if (ok) { const p = min(r, pas); a.x = px + ok[0] * p; a.y = py + ok[1] * p; if (va) [a.bx, a.by] = ok; break; } }
      pose_(a, px, py); elan_();
    }
    const P = L.filter((a) => !a.poids && !a.sitting && !a.on); for (let i = 0; i < P.length; i++) for (let j = i + 1; j < P.length; j++) { const a = P[i], b = P[j], dx = b.x - a.x, dy = b.y - a.y, d = hyp(dx, dy); if (d < ecart(a, b) && d > .1) { const e = min(.9, (ecart(a, b) - d) / 2) / d; a.x -= dx * e; a.y -= dy * e; b.x += dx * e; b.y += dy * e; } }      // deux qui poussent se frôlent : chacun rentre l'épaule
    for (const a of P) for (const C of M) { if (C.wheel || C.pusher === a || C.crew?.includes(a)) continue; const rx = a.x - C.x, ry = a.y - C.y; if (abs(rx) > 14 || abs(ry) > 14) continue; const ux = C.cu, uy = C.su, f = rx * ux + ry * uy, g = rx * uy - ry * ux, pf = 10.7 - abs(f), pg = 4.4 - abs(g); if (pf <= 0 || pg <= 0) continue; if (pg < pf) { const s = min(1.4, pg) * (g < 0 ? -1 : 1); a.x += uy * s; a.y -= ux * s; } else { const s = min(1.4, pf) * (f < 0 ? -1 : 1); a.x += ux * s; a.y += uy * s; } }      // et il efface l'épaule devant un brancard qui le frôle
    for (const a of L) { const dx = a.x - a.u0, dy = a.y - a.v0; { const l = a.fx == null || !dt ? 1 : hyp(a.x - a.fx, a.y - a.fy) / dt; /* bloqué face à quelqu'un : au bout d'une seconde on se met de profil et l'on se faufile */ a.coince = a.poids && !a.pas && l < 5 && hyp(a.x - a.tx - a.ex - a.lx, a.y - a.ty - a.ey - a.ly) > 6 ? min(2.4, (a.coince || 0) + dt) : max(0, (a.coince || 0) - .9 * dt); } if (dt) { const k = a.fx == null || !a.seen ? 0 : 1 / dt; a.ux_ = (a.x - a.fx) * k; a.uy_ = (a.y - a.fy) * k; if (hyp(a.ux_, a.uy_) > 60) a.ux_ = a.uy_ = 0; } if (a.fx != null && a.seen) { a.mx = a.x - a.fx; a.my = a.y - a.fy; a.moved = hyp(a.mx, a.my); if (a.moved > 14) a.moved = a.mx = a.my = 0; } /* le pas suit le chemin vraiment fait */ a.fx = a.x; a.fy = a.y; if (dx || dy) { a.cx += dx; a.cy += dy; } }
  };
  // Chacun garde ses distances : on s'écarte d'un pas pour laisser passer, on se croise par la droite, on contourne un brancard.
  const apart = (list, blocks) => {
    const kd = Math.exp(-2.2 * dt); for (const a of list) { a.sx *= kd; a.sy *= kd; const c = a.give || (inHall(a.tx, a.ty) ? 6.5 : 2.7); a.cap = a.cap == null || c > a.cap ? c : max(c, a.cap - 9 * dt); }      // le couloir finit : on revient dans l'axe de la porte, sans saut
    const push = (a, dx, dy, k) => { a.sx += dx * k; a.sy += dy * k; const c = a.cap, l = hyp(a.sx, a.sy); if (l > c) { a.sx *= c / l; a.sy *= c / l; } };
    // Rangés d'ouest en est : on ne compare que ceux qui peuvent se toucher.
    for (const a of list) a.ax = a.tx + a.ex + a.sx; list.sort((a, b) => a.ax - b.ax);
    for (let i = 0; i < list.length; i++) {
      const a = list[i], X = a.tx + a.ex + a.sx, Y = a.ty + a.ey + a.sy;
      for (let j = i + 1; j < list.length; j++) {
        const b = list[j]; if (b.ax - a.ax > 14) break; const dx = X - b.tx - b.ex - b.sx, dy = Y - b.ty - b.ey - b.sy, face = !a.fixed && !b.fixed && a.pose === "walk" && b.pose === "walk" && cos(a.th - b.th) < .2, r = (a.r + b.r) * (face ? 2 : 1); if (abs(dx) > r || abs(dy) > r) continue; const d = hyp(dx, dy); if (d >= (a.fixed && b.fixed ? min(r, 4.2) : r)) continue;
        if (face) { const w = min(1, 8 * dt) * (r - d) * .6; push(a, -sin(a.th), cos(a.th), w); push(b, -sin(b.th), cos(b.th), w); continue; }
        const w = min(1, 9 * dt) * ((a.fixed && b.fixed ? min(r, 4.2) : r) - d), ux = d > .05 ? dx / d : cos(a.seed * 9), uy = d > .05 ? dy / d : sin(a.seed * 9), fixes = a.fixed && b.fixed; if (fixes && (a.push || b.push || a.sitting || b.sitting || a.pas || b.pas || a.al < .5 || b.al < .5)) continue; const cede = (q) => q.fond && q.give && !q.sitting && !q.pas && !q.prise, wa = fixes ? (a.prise && !b.prise ? 0 : b.prise && !a.prise ? 1 : .5) : a.fixed ? (cede(a) ? .6 : 0) : b.fixed ? 1 : .5, wb = fixes ? 1 - wa : b.fixed ? (cede(b) ? .6 : 0) : a.fixed ? 1 : .5; if (wa) push(a, ux, uy, w * wa); if (wb) push(b, -ux, -uy, w * wb);
      }
      if (a.lying || a.sitting || a.prise) continue; const pose_ = a.fixed && !a.give;
      for (const c of blocks) { if (c.pusher === a || c.crew?.includes(a) || (c.sol && (a.mop || a.fixed))) continue; if (!c.sol && !c.wheel && c.v > 1 && inHall(X, Y)) a.cap = max(a.cap, 8); else if (pose_) continue; const rx = X - c.x, ry = Y - c.y; if (abs(rx) > 16 || abs(ry) > 16) continue; const ux = cos(c.h), uy = sin(c.h), f = clamp(rx * ux + ry * uy, -c.L, c.L), qx = rx - ux * f, qy = ry - uy * f, d = hyp(qx, qy), r = c.R + a.r; if (d < r) { const w = min(1, 10 * dt) * (r - d); push(a, d > .1 ? qx / d : -uy, d > .1 ? qy / d : ux, w); } }
    }
  };
  const elan = (m, sec) => allure(clamp((now - m.t0) / (m.t1 - m.t0 || 1e-6), 0, 1), min(.4, sec * cadence / max(.01, m.t1 - m.t0)));
  // Le moteur envoie le médecin du côté est, le dos à la caméra. Seul au lit, il passe à l'ouest : on voit ce qu'il fait. Qui vient après prend l'autre côté.
  const cote = (s, l, neuf = false) => { const T = s?.cur, q = T?.place; if (!l || !q?.bed || !q.ide || !q.doc || !T.p || T.mate || (l !== q.doc && l !== q.ide)) return l; if (T.cote == null || neuf) { let o = 0, e = 0; for (const z of S.staff) { const Z = z !== s && z.cur; if (!Z || Z.p !== T.p || Z.place !== q) continue; const c = Z.mate ? (z.role === "doc" ? -1 : 1) : Z.cote; if (c > 0) o = 1; else if (c < 0) e = 1; } T.cote = o && !e ? -1 : 1; } return T.cote > 0 ? q.ide : q.doc; };
  const reel = (a, l) => (a.ici?.[0] === l ? a.ici[1] : l);
  // Sans tâche, on ne s'entasse pas : si la place que donne le moteur est contre un collègue, on prend un autre lieu de la salle, ou le couloir d'à côté.
  const CHEZ = { doc: "poste", ide: "poste", br: "logis", ash: "logis" }, repos = (s, a, l) => {
    if (a.rep?.[0] === l && a.rep[2]) return a.rep[1]; const z = H.byId[CHEZ[s.role]], home = z?.spots.home; if (!home?.includes(l)) return l; const autres = []; for (const q of S.staff) if (q !== s) { const b = folk.get("s" + q.id); if (b?.rep) autres.push(endOf(b.rep[1])); }
    const loin = (c) => { const [x, y] = endOf(c); let d = 99; for (const [u, v] of autres) d = min(d, hyp(u - x, v - y)); return d; }, [x0, y0] = endOf(l); let c = l; if (loin(l) < 9.2 || foule.encombre(...endOf(l), 7.5, a)) { const L = [...home, ...(foule.vie(z) || []).filter((q) => !/^sit/.test(q.pose)).map((q) => q.loc), ...foule.niches.filter((q) => hyp(endOf(q)[0] - x0, endOf(q)[1] - y0) < 90).sort((p, q) => hyp(endOf(p)[0] - x0, endOf(p)[1] - y0) - hyp(endOf(q)[0] - x0, endOf(q)[1] - y0))]; c = L.find((q) => loin(q) >= 9.2 && !S.staff.some((z) => z !== s && z.at === q && !folk.get("s" + z.id)?.rep) && !foule.encombre(...endOf(q), 7.5, a)) || l; } a.rep = [l, c, ready]; return c;
  };
  /** Les brancards à l'arrêt : on en fait le tour. Dans une salle, la tête est au mur ; dehors, on passe du côté de la rue. */
  const arretes = (a) => { const l = []; for (const C of carts.values()) if (!C.wheel && C.x != null && !C.c.mv && C.c !== a.p?.cart) l.push({ x: C.x, y: C.y, h: C.h, bout: C.x > 0 ? 1 : cos(C.h) > 0 ? -1 : 1 }); return l; };
  const retard = (a) => hyp(a.tx + a.ex - a.fx, a.ty + a.ey - a.fy);
  const follow = (a, q, lane) => { const m = q.mv; m.path ??= buildPath(H, a.s ? { from: reel(a, m.from), to: a.s.cur ? cote(a.s, m.to, true) : repos(a.s, a, m.to) } : m, lane, 6.5); if (!m.tour) { m.tour = 1; contourner(m.path, arretes(a)); } // Un brancard barre la route : on le laisse passer, puis on rattrape son retard.
    const s0 = m.path.len * elan(m, .4); if (a.mvt !== m) { a.mvt = m; a.lag = 0; } let gene = false; if (!saut && !a.s?.pushing) for (const c of carts.values()) { if (c.wheel || c.v < 1 || c.pusher === a || c.x == null || hyp(c.x - a.x, c.y - a.y) > 26) continue; for (const e of [3, 7]) { const q = locate(m.path, s0 - a.lag + e), dx = q[0] - c.x, dy = q[1] - c.y, f = dx * cos(c.h) + dy * sin(c.h), g = dx * sin(c.h) - dy * cos(c.h); if (f > -12 && f < 16 && abs(g) < 6.2) gene = true; } }
    const vm = m.path.len / max(.05, m.t1 - m.t0) * cadence; if (a.adieu > 0 && s0 < 60) { a.arret ??= min(s0, 1.5); a.lag = max(a.lag, s0 - a.arret); } else if (!saut && a.seen && a.fx != null && retard(a) > 7) a.lag = min(s0, a.lag + vm * dt * min(1.3, (retard(a) - 7) / 5)); /* retenu derrière quelqu'un : sa place l'attend */ else a.lag = gene ? min(26, a.lag + vm * dt) : max(0, a.lag - (a.lag > 14 ? 17 : 10) * dt); const s = max(0, s0 - a.lag), z = locate(m.path, s); const [bx, by] = bord(z[0], z[1], z[2], z[3]); place(a, bx, by, z[2] || z[3] ? capMarche(m.path, s) : a.th ?? m.to.h, m.path.len / max(.05, m.t1 - m.t0) * a.rate); };
  // Dehors, les trottoirs sont étroits : on n'en descend pas pour se croiser, on ne frôle ni la grille ni les arbres.
  const bord = (x, y, dx = 0, dy = 0) => { const [X0] = VILLE.hopital, [XW, , , YS] = VILLE.campus, py = VILLE.passage.y; if (x > X0 + 2 && y < YS - 8) return H.couloirs.large(x, y, { dx, dy }); if (y > YS - 5 && (x > X0 || x < X0 - 18)) return [x, clamp(y, YS + 2.6, YS + 5)]; if (y > py + 40 && x > X0 - 24) return [clamp(x, X0 - 10.4, X0 - 2), y]; if (x < XW + 3 && abs(y - py) > 11) return [clamp(x, XW - 5, XW - 2), y]; return x < XW + 8 && abs(y - py) < 11 ? [x, py + clamp(y - py, -7.4, 7.4)] : [x, y]; };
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
    const L = w.lying, T_ = a.body.t, y = a.act.sync || 0, d = (a.tx + a.lx - w.x) * sin(w.h) - (a.ty + a.ly - w.y) * cos(w.h) > 0 ? 1 : -1, u = T_ * 2.4, V = w.body.mains; let A, B; a.trempe = false;
    // Le vrai poignet, la vraie cheville : un point du corps, puis un écart (vers la tête, vers le soignant, au-dessus).
    const Q = !L || !zone ? null : zone === "tete" ? surLui(w, 5.1, .55 * d, 3.0, []) : !V ? null : zone === "main" ? [V[3], V[4], V[5]] : zone === "bras" ? [V[0], V[1], V[2]] : zone === "jambe" ? [V[9], V[10], V[11]] : null;
    if (Q && /^(coud|platre|care|reduit)$/.test(pose)) {
      const s = w.look.scale, ux = cos(w.h), uy = sin(w.h), vers = ([v, l, z]) => [Q[0] + (uy * d * l - ux * v) * s, Q[1] + (-ux * d * l - uy * v) * s, Q[2] + z * s], h = zone === "tete" ? 0 : .3, D = zone === "jambe" ? .9 : 0;
      if (pose === "coud") { const q = (y / 1.9) % 1, pic = ease(q / .18) * (1 - ease((q - .26) / .1)), f = ease((q - .34) / .28) * (1 - ease((q - .78) / .22)); A = [-.5 * d, .4, .3 + h]; B = [(.4 + .5 * f) * d, .5, .8 + h - .35 * pic + 2.1 * f]; }
      else if (pose === "reduit") { A = [-.35 * d, .25, .25]; B = [.35 * d, .3, .25]; }
      else if (a.tape) { A = [D + .5, .4, .8]; B = [D - .4, .4, .9 + .7 * abs(sin(T_ * 8))]; }
      else if (pose === "platre") { const q = y % 8, v = q * 5.2, r = .7 * sin(q * 5); if (q < 1.4) { a.trempe = true; return; } if (q > 5.2) { A = [D + r + .2, .5, .75]; B = [D + r - .3, -.4, .8]; } else { A = [D + .3, .85 * cos(v), .35 + .8 * sin(v)]; B = [D - .3, -.85 * cos(v), .35 - .8 * sin(v)]; } }
      else if (zone === "tete") { A = [.5 + .1 * sin(u), .5, .4]; B = [-.4 + .15 * sin(u + 2), .6, .5]; }
      else { const v = T_ * 4.2; A = [D + .3, .8 * cos(v), .4 + .7 * sin(v)]; B = [D - .35, .3, .5]; }
      if (!PRECIS.test(pose) && (d < 0 ? A[0] < B[0] : A[0] > B[0])) [A, B] = [B, A]; return prendre(a, vers(A), vers(B));
    }
    if (pose === "inject" || pose === "pique") { const q = y % 5, k = pose === "pique" ? ease((q - 1) / .9) * (1 - ease((q - 3.4) / .4)) : ease((T_ % 4) / 1.2) * (1 - ease((T_ % 4 - 3) / .6)); A = L ? [d > 0 ? .4 : 1.8, 2.45, 2.2] : [1.2, 1.9, 2.0]; B = L ? [d > 0 ? 1.7 : .5, 2.25, 3.5 - .95 * k] : [1.9, 1.95, 2.7 - .65 * k]; }
    else if (pose === "exam") { const k = Math.floor(T_ / 1.5) % 3, f = ease((T_ / 1.5 % 1 - .7) / .3), q = (n) => (n % 3 - 1), m = q(k) + (q(k + 1) - q(k)) * f; A = L ? [.9, 1.5, 2.4] : [2.2, 1.9, .7]; B = L ? [2.5 + .5 * m, .35 - .5 * m, 3.0] : [2.6 + .5 * m, .5, 1.75]; }
    else if (pose === "cpr") { const k = .62 * presse(y); A = [2.3, .25, 3.35 - k]; B = [2.55, .05, 3.55 - k]; }
    else if (pose === "coud") { const q = (y / 1.9) % 1, pic = ease(q / .18) * (1 - ease((q - .26) / .1)), f = ease((q - .34) / .28) * (1 - ease((q - .78) / .22)); A = L ? [.6, 2.3, 2.3] : [1.1, 1.9, 2]; B = L ? [1.1 + .5 * f, 2.2, 2.6 - .25 * pic + 2.3 * f] : [1.6 + 1.6 * f, 1.95, 2.3 - .2 * pic]; }
    else if (pose === "ausculte") { const s = y / 2.6, n = Math.floor(s) % 4, m = (n + 1) % 4, f = ease((s % 1 - .82) / .18), V = [3.1, 3.1, 2.3, 2.3], O = [.5, -.4, -.4, .5]; A = L ? [.9, 1.5, 2.4] : [2.2, 1.9, .7]; B = [V[n] + (V[m] - V[n]) * f, O[n] + (O[m] - O[n]) * f, (L ? 2.75 : 1.75) + .7 * sin(PI * f)]; }
    else if (pose === "gorgeVoir") { const q = y % 4.6, k = ease((q - .6) / .5) * (1 - ease((q - 3) / .5)); A = [4.4, 1.2, 3 - .2 * k]; B = [5.0, .9, 4.1 - .9 * k]; }
    else if (pose === "insuffle") { const q = y % 2.6, k = ease(q / .45) * (1 - ease((q - .8) / .6)); A = [4.6, .2, 3.1]; B = [5.1, .75 - .15 * k, 3.7]; }
    else if (pose === "reflexe") { const q = y % 2.4, arme = ease((q - .3) / .5) * (1 - ease((q - .92) / .08)), k = ease((q - .92) / .08) * (1 - ease((q - 1.15) / .35)); if (L) return; A = [-.75, -.65 * d + .5, 1.9]; B = [-.35 + 1.1 * arme - .35 * k, -.65 * d, 3.5 + .3 * arme - .55 * k]; }
    else if (pose === "platre" || pose === "reduit") return;
    else if (zone === "jambe") { const q = 2 * T_ * 2.5; A = L ? [-3.3 + .15 * sin(q), .95 + .75 * cos(q), 1.5 + .75 * sin(q)] : [-1, .8, 2.6]; B = L ? [-3.7 + .15 * sin(q), .95 - .75 * cos(q), 1.5 - .75 * sin(q)] : [-1, .8, 3]; }
    else if (zone === "bras") { const q = 2 * T_ * 2.5; A = L ? [.7, 2.4 + .55 * cos(q), 2.1 + .55 * sin(q)] : [1.1, 1.9, 2]; B = L ? [1.0, 2.4 - .55 * cos(q), 2.1 - .55 * sin(q)] : [1.4, 1.9, 2]; }
    else { A = L ? [1.7 + .25 * sin(u), 1.1 + .15 * cos(u), 2.85] : [2.0 + .2 * sin(u), 1.6, 1.5]; B = L ? [.5 + .25 * sin(u + 2), 1.0 + .15 * cos(u + 2), 2.8] : [1.2 + .2 * sin(u + 2), 1.75, 1.7]; }
    if (zone === "ventre") { A[0] -= 1.7; B[0] -= 1.7; }
    // La main la plus proche de la tête : la gauche ou la droite, selon le côté du lit où l'on se tient ; on ne croise pas les bras.
    if (L && d < 0 && !PRECIS.test(pose) && A[0] < B[0]) { const q = A; A = B; B = q; } else if (L && d > 0 && A[0] > B[0] && !PRECIS.test(pose)) { const q = A; A = B; B = q; }
    prendre(a, surLui(w, A[0], A[1] * d, A[2], OU[0]), surLui(w, B[0], B[1] * d, B[2], OU[1]));
  };
  /** Pose les deux mains sur deux points du monde ; d'un geste à l'autre, elles y vont sans sauter. */
  const prendre = (a, p, q) => { const m = (a.mains ??= [[...p], [...q]]), k = a.tenait ? min(1, 11 * dt) : 1; for (let i = 0; i < 3; i++) { m[0][i] += (p[i] - m[0][i]) * k; m[1][i] += (q[i] - m[1][i]) * k; } a.prise = true; };
  // À quelle distance on se tient de l'axe : contre le bord, pas dedans.
  const BORD = { reveil: 5.9, lit: 5.9, bloc: 4.9 };
  const auChevet = (a, s, T, w, pose) => {
    const p = T.p, ux = cos(w.h), uy = sin(w.h), zone = T.kind === "soin" ? zoneDe(p) : null, d0 = (a.tx - w.x) * uy - (a.ty - w.y) * ux > 0 ? 1 : -1, pris = (k) => { const x = w.x + uy * k * 5.2, y = w.y - ux * k * 5.2; for (const C of carts.values()) if (C.x != null && !C.wheel && C.rider !== w && hyp(C.x - w.x, C.y - w.y) > 4) { const X = x - C.x, Y = y - C.y; if (abs(X * cos(C.h) + Y * sin(C.h)) < 10.5 && abs(X * sin(C.h) - Y * cos(C.h)) < 4.2) return true; } return false; }, coince = pris(d0) && pris(-d0), d = pris(d0) && !coince ? -d0 : d0; /* un autre brancard occupe ce côté : on soigne de l'autre, ou depuis les pieds */ if (hyp(a.tx - w.tx, a.ty - w.ty) > 14) return;
    if (pose === "drip") { const m = p.place?.perf || (p.bed || p.place)?.mon; const V = p.bed?.mod.v; if (m && (V ? abs(m[1] - a.ty) : abs(m[0] - a.tx)) < 8) { const e = p.place?.perf ? 4 : 5; a.ox = m[0] + (V ? e : 0) - a.tx; a.oy = m[1] + (V ? 0 : e) - a.ty; a.th = V ? O : N; a.face = null; const z = floorZ(m[0], m[1]) + 11.7 + .3 * sin(t * 3), q = (u, z) => (V ? [m[0] + 1, m[1] - u, z] : [m[0] + u, m[1] + 1, z]); if (!a.pas2) prendre(a, q(-1.7, z), q(1.5 + .4 * sin(t * 5), z + .9 * sin(t * 2.1))); a.pose = "care"; return; } a.pose = pose = "care"; }
    if (w.lying && coince) { a.ox = w.x + ux * 13.6 - a.tx; a.oy = w.y + uy * 13.6 - a.ty; if (!a.pas2) { a.th = Math.atan2(-uy, -ux); if (TOUCHE.test(pose)) a.pose = "listen"; } return; }
    if (w.lying) { // Du côté est, on tourne le dos à la caméra : on se range vers les pieds, le visage du patient reste visible.
      const est = (d > 0 && uy > .5) || (d < 0 && ux > .5), v = (pose === "insuffle" ? 3.4 : pose === "cpr" ? 1.9 : zone === "jambe" ? -3.6 : zone === "main" || zone === "bras" ? -.6 : zone === "tete" ? (est ? .6 : 1) : T.mate ? (s.role === "ide" ? -2.8 : est ? -1 : 1) : est ? (/^(talk|read|write|listen)$/.test(pose) ? -3.9 : -1.5) : .3) * w.look.scale, b = pose === "cpr" ? -.5 : 0, D = (BORD[p.bed?.kind] || 5.2) + b; a.ox = (uy * d) * D - ux * v + w.x - a.tx; a.oy = (-ux * d) * D - uy * v + w.y - a.ty; a.recul = !!T.mate; }
    else if (p.place?.kind === "consult") { a.ox = w.tx - 5.2 - a.tx; a.oy = w.ty + 3.4 - a.ty; }      // de côté : on voit les deux
    else { const dx = a.tx - w.tx, dy = a.ty - w.ty, l = hyp(dx, dy) || 1, D = 5; if (l > D) { a.ox = dx / l * (D - l); a.oy = dy / l * (D - l); } }
    if (!a.pas2) { const o = surLui(w, zone === "jambe" ? -3.4 : zone === "tete" ? 4.4 : 1.6, 0, 0, OU[0]); a.th = Math.atan2(o[1] - a.y, o[0] - a.x); if (TOUCHE.test(pose)) { if (pose === "wrap") a.pose = "care"; mains(a, w, pose, T.mate && s.role === "ide" && pose === "care" ? "ventre" : zone); } }
  };
  const faceTo = (a, x, y) => { a.th = Math.atan2(y - a.ty, x - a.tx); };
  // Un geste après l'autre, tirés au sort, et jamais deux fois le même de suite quand on a le choix.
  const pick = (a, n, d, l) => { const k = Math.floor(t / d + a.seed * 7), u = (k) => Math.floor(h1(k + a.seed * 3 + n) * l.length), i = u(k); return varier(l, i, (j) => u(k - j)); };

  // Deux collègues du même métier ne se ressemblent pas : la peau, les cheveux et la coupe diffèrent, au moins pour deux des trois.
  // Dans une équipe, deux personnes se distinguent : une future maman, une soignante voilée, un ancien, un interne tout jeune.
  const sortes = new Map(), sorteDe = (s) => {
    if (!sortes.size) { const n = Math.floor(h1(S.garde.seed * 1.7) * 4), Q = [["enceinte", (z) => z.f && /^(ide|doc)$/.test(z.role)], ["ancien", (z) => z.role !== "ash"], ["voile", (z) => z.f && z.role !== "br"], ["jeune", (z) => z.role === "doc" || z.role === "ide"]]; for (const k of [n, (n + 1) % 4]) { const z = S.staff.filter((q) => !sortes.has(q) && Q[k][1](q)).sort((a, b) => h1(a.seed) - h1(b.seed))[0]; if (z) sortes.set(z, Q[k][0]); } sortes.set(0, 0); }
    return sortes.get(s) || null;
  };
  const visages = new Map(), visage = (s) => {
    let L, best = -1, B; const sig = (l) => [l.pal[0], l.pal[1], l.wear.find((w) => /^(hair|veil)/.test(w)) + l.wear.includes("beard")].map(String);
    for (let j = 0; j < 14; j++) { L = lookOf(s.seed + j * 5.31, { role: s.role, f: s.f, age: 34, vie: true, sorte: sorteDe(s) }); const q = sig(L); let m = 3; for (const [z, l] of visages) if (z.role === s.role && z !== s) m = min(m, sig(l).filter((v, i) => v !== q[i]).length); if (m > best) { best = m; B = L; } if (m > 1) break; }
    visages.set(s, B); return B;
  };

  // Les deux poignées d'un brancard (aux pieds) ou d'un fauteuil (derrière), pour la main gauche puis la droite de qui pousse.
  /** Au départ on charge, les bras se plient et le corps vient sur la barre ; à l'arrêt on retient, bras tendus (C.elan). */
  const barre = (C, fauteuil) => { const ux = cos(C.h), uy = sin(C.h), f = fauteuil ? -3.5 : 10.3, l = fauteuil ? 2.5 : -1.5, z = floorZ(C.x, C.y) + (fauteuil ? 9.5 : C.pro ? 8.5 : 8.7); return [1, -1].map((s) => [C.x + ux * f + uy * l * s, C.y + uy * f - ux * l * s, z]); };

  // Un brancard des secours qui repart : on se plaque contre le lit et on le laisse passer.
  const passage = (a) => { for (const C of carts.values()) if (C.pro && C.v > .5 && C.x > 0 && hyp(C.x - a.tx, C.y - a.ty) < 13) return C; return null; };
  /** Le drap de transfert : on compte, puis on tire. cote : 1 aux pieds du brancard, -1 de l'autre côté du lit. */
  const tirer = (a, w, cote) => {
    if (w?.gl == null) return false; const ux = cos(w.h), uy = sin(w.h), z = floorZ(w.x, w.y) + w.bedZ + .5, P = (f, l) => [w.x + ux * f + uy * l, w.y + uy * f - ux * l, z]; a.act.tire = w.gl; a.pose = "tire";
    if (cote > 0) { const n = (w.x - a.tx) * uy - (w.y - a.ty) * ux; a.ox = uy * n * .45; a.oy = -ux * n * .45; faceTo(a, w.x, w.y); prendre(a, P(7.2, -2.4), P(7.2, 2.4)); }
    else { const d = (a.x - w.x) * uy - (a.y - w.y) * ux > 0 ? 1 : -1; faceTo(a, w.x, w.y); prendre(a, P(2.4 * d, 3.2 * d), P(-2.4 * d, 3.2 * d)); } return true;
  };

  /* ---------- L'équipe ---------- */
  const staffer = (s, a) => {
    a.fixed = a.back = a.brisk = false; a.give = 0; a.ox = a.oy = 0; a.add = []; a.held = a.grip = a.face = a.geste = null; a.recul = a.trempe = a.tape = false; a.act.moue = 0; a.tenait = a.prise; a.prise = false; a.doing = "disponible"; const T = s.cur, C = s.pushing && carts.get(s.pushing.id);
    if (C) {
      // Un fauteuil se pousse par derrière ; un brancard, par les pieds : on fait face à celui qu'on emmène.
      const g = C.wheel ? -6.4 : BRAS - (C.elan || 0); C.pusher = a; a.roue = null; place(a, C.x + cos(C.h) * g, C.y + sin(C.h) * g, C.wheel ? C.h : C.h + PI, a.push === C ? 120 : 0); a.turn = 14; a.pose = C.v > .5 ? "push" : "pushIdle"; a.back = C.rev; a.fixed = true; a.push = C; a.grip = barre(C, C.wheel); a.doing = T?.p && !T.tail ? (T.kind === "back" ? "ramène " : "emmène ") + T.p.nom : "range un brancard"; if (s.role === "ash") mopping(s, a, T); return;
    }
    a.push = null; a.turn = 0;
    if (s.mv) {
      follow(a, s, s.role === "ash" ? 6.6 : 7.4); a.brisk = !!T?.hurry; a.pose = a.brisk ? "court" : "walk";
      if (T) { a.doing = "va : " + label(T); if (s.role === "ide" && ["soin", "bilan", "plug"].includes(T.kind)) { a.held = "tray"; a.add = ["kit"]; } else if (s.role === "doc" && T.kind === "syn") { a.held = "tray"; a.add = ["tablet"]; } } else a.doing = "retourne à son poste";
    } else {
      if (a.rep && a.rep[0] !== s.at) a.rep = null; a.ici = [s.at, a.rep ? a.rep[1] : T ? cote(s, s.at) : repos(s, a, s.at)]; stand(a, reel(a, s.at)); const p = T?.p, w = p && folk.get(p.id);
      if (T && T.state === "doing") {
        const e = now - T.t1, f = clamp(e / (T.dur || 1), 0, 1); a.fixed = true; a.doing = label(T); let [, pose, add] = GESTES[T.kind]?.find((q) => f <= q[0]) || [1, "idle", []];
        if (T.kind === "soin") { const q = SOINS[p.info.motif] || "care"; const long = q === "platre" || q === "coud"; pose = f < .12 || f > (long ? .93 : .87) ? "talk" : long && f > .85 ? "care" : q; a.tape = q === "platre" && pose === "care"; add = pose === "care" && !long && TIENT[p.info.motif] || OUTIL[pose === "care" && !long && zoneDe(p) === "main" ? "bande" : pose] || []; }
        if (T.kind === "arret") {
          // On masse, on s'écarte, on choque, et on recommence. Le tracé repart vers la fin.
          const c = (t - (T.vt ??= t)) % 6.5, n = Math.floor((t - T.vt) / 6.5), doc = s.role === "doc", masse = doc === (Math.floor(n / 2) % 2 === 0), choc = c > 4.2 && c < 5.5; a.act.moue = 1;
          // Un massage fatigue : toutes les deux boucles, on se relaie. L'autre ventile au ballon, pique, ou pose les palettes.
          pose = f > .85 ? "talk" : choc ? (doc ? "care" : "type") : masse ? "cpr" : c < 2.6 || doc ? "insuffle" : "pique"; add = choc && doc ? ["palettes", "gloves"] : OUTIL[pose] || ["gloves"]; if (pose === "cpr") { p.cpr = t; a.masse = t; }
          if (f < .85) { if (!doc && c > 4.4 && T.dit == null) { T.dit = n; say(a, "On s'écarte… choc !", 1.8, "bad"); } if (doc && c > 5 && c < 5.1) p.choc = t; }
        } else if (T.kind === "rea") { const cpr = p.info.motif === 15, k = Math.floor(e / 2.2) % 3; a.act.moue = f > .85 ? 0 : 1; pose = s.role === "doc" ? (f > .8 ? "talk" : cpr ? "cpr" : k === 1 ? "ausculte" : "exam") : k === 1 ? "drip" : k === 2 && /^(7|15|26|35|38)$/.test(p.info.motif) ? "insuffle" : "pique"; add = OUTIL[pose] || (cpr ? ["gloves"] : []); if (cpr && f < .8) p.cpr = t; }
        if (T.kind === "bloc") { if (s.role === "ide") { pose = f < .68 ? "write" : "talk"; add = f < .68 ? ["clipboard"] : []; } add = ["scrubcap", ...add]; } if (T.kind === "exam" && pose === "exam" && !p.old && /^(12|31)$/.test(p.info.motif)) { pose = "gorgeVoir"; add = OUTIL.gorgeVoir; }
        // L'horloge du geste part quand on est en place ; le patient la partage, et répond.
        if (a.gp !== pose || a.gT !== T || a.pas2) { a.gp = pose; a.gT = T; a.g0 = t; } a.act.sync = t - a.g0; if (pose === "cpr") p.syn = a.act.sync; a.geste = pose; a.pose = pose; a.add = add;
        // Le défibrillateur : elle s'écarte du lit et se tourne vers le chariot.
        if (T.kind === "arret" && pose === "type" && a.kart) { a.ox = a.kart.x - a.tx; a.oy = a.kart.y - 5.4 - a.ty; a.th = S_; }
        else if (s.role === "br") { const q = !T.wheel && quais.get(T.place.side); if (!T.wheel) { a.pose = "pushIdle"; tirer(a, w, 1); } if (q && a.pose !== "tire" && (T.kind === "back" || T.pool)) { a.ox = q[0]; a.oy = q[1]; } }
        else if (w) { a.face = w; const C = passage(a); if (C) { a.give = 8; a.geste = null; a.pose = "listen"; faceTo(a, C.x, C.y); } else auChevet(a, s, T, w, pose); }
      } else if (T?.apres) {
        // Après un arrêt cardiaque, ils en reparlent, face à face, chacun son tour.
        const z = T.mate?.by, b = z && z.cur === T.mate && folk.get("s" + z.id), tour = Math.floor(tr / 3.2) % 2 === (s.role === "doc" ? 0 : 1); a.fixed = true; a.doing = "reparle de ce qui vient de se passer"; a.pose = tour ? "talk" : "listen"; if (b?.tx != null) { a.face = b; faceTo(a, b.x, b.y); }
      } else if (T) {
        a.pose = "idle"; a.doing = label(T); if (T.state === "wait") { a.doing = "attend un collègue : " + label(T); a.pose = "listen"; if (w) faceTo(a, w.tx, w.ty); } if (T.state === "called") { a.doing = "appelle " + p.nom; a.pose = "read"; a.add = ["tablet"]; }
      } else { const desk = s.role !== "br" && s.role !== "ash" && s.hi < 3 && s.home && (!a.rep || a.rep[1] === s.at), q = pick(a, 1, 9, LIBRE[s.role]); a.pose = desk && h1(Math.floor(t / 11) + a.seed) < .6 ? "type" : q[0] === "type" && !desk ? "idle" : q[0]; a.add = a.pose === q[0] ? q[1] : [];
        // Après avoir massé, on souffle ; entre collègues, on se parle, à tour de rôle.
        if (a.masse && t - a.masse < 9) { a.pose = "etireDos"; a.add = []; }
        else if (s.las && !s.off && a.pose !== "type" && h1(Math.floor(t / 6) + a.seed * 13) < .4) { a.pose = "baille"; a.add = []; }      // quarante minutes sans souffler
        else if (!s.off && a.pose !== "type") for (const z of S.staff) if (z !== s && !z.cur && !z.mv && !z.off && !z.pushing) { const b = folk.get("s" + z.id); if (b?.tx == null || b.pose === "type" || hyp(b.tx - a.tx, b.ty - a.ty) > 9) continue; if (h1(Math.floor(t / 9) + s.id * z.id * .37 + s.id + z.id) < .45) { faceTo(a, b.tx, b.ty); a.pose = (Math.floor(t / 4) % 2 === 0) === s.id < z.id ? "papote" : "listen"; a.add = []; } break; }
      }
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
    const clean = T?.kind === "clean", wipe = doing && clean && T.phase !== "mop", scrub = doing && !wipe, parked = clean && T.state === "doing" && m.st === "gare" && !scrub, libre = !T && !s.mv && !a.push && a.moved < .1 && !a.pas2; let tx = X + fx * 5.2, ty = Y + fy * 5.2, foot = null, st = "roule";
    if (doing && m.at !== T.id + (T.phase || "")) { m.at = T.id + (T.phase || ""); const e = 1; const u = T.spill ? 6.8 * e : 5.6, v = T.spill ? -1 : 1.8, V = T.spill ? T.spill.v : T.place?.mod?.v; m.px = a.tx + (V ? v : u); m.py = a.ty + (V ? u : v); m.c = 0; }
    if (libre) { if (m.st !== "gare") { m.px = m.x; m.py = m.y; } tx = m.px; ty = m.py; st = "gare"; }      // rien à faire : le balai reste dans son seau, il souffle, il boit, il regarde son téléphone
    if (wipe || parked) { tx = m.px; ty = m.py; st = "gare"; if (wipe) { const q = T.place, c = q.bed || q.sit, e = now - T.t1; a.pose = "wipe"; a.add = ["rag", "spray", "gloves"]; a.fixed = true; const k = 2.9 * [0, 1, 0, -1][max(0, Math.floor(e / 2)) % 4] - 1; if (q.mod?.v) { a.ox = k; a.th = c[1] > a.ty ? S_ : N; } else { a.oy = k; a.th = c[0] > a.tx ? E : O; } } }
    if (scrub) {
      const V = !T.spill && T.place?.mod?.v || T.spill?.v, [cx, cy] = T.spill ? [T.spill.x, T.spill.y] : V ? [a.tx - 6.4, a.ty] : [a.tx, a.ty - 6.4], k = (m.c = (m.c || 0) + dt) % 7.5; tx = m.px; ty = m.py; st = "frotte"; a.th = V ? O : N; a.fixed = true; a.give = 6; tx += a.sx * 1.25; ty += a.sy * 1.25; a.pose = "sweep";
      if (k < 1.5) { const u = k / 1.5; foot = [m.x, m.y, FL + 2 + 3.2 * abs(sin(u * PI * 2))]; a.act.sway = clamp((m.x - X) / 6, -1, 1) * .8; m.wy = 0; }
      else { const q = (k - 1.5) * 2.7, sw = sin(q); { const g = 2.6 - 4.6 * (k - 1.5) / 6 + .5 * cos(q * 2); foot = V ? [cx + g, cy - sw * 3.6, FL + .02] : [cx + sw * 3.6, cy + g, FL + .02]; } a.act.sway = sw; m.wy = .35 * cos(q); }
    }
    // Un brancard passe : le seau se range de son côté.
    for (const C of carts.values()) if (!C.wheel && C.v > 1 && C.x != null) { const c = cos(C.h), n = sin(C.h), f = (tx - C.x) * c + (ty - C.y) * n, g = (tx - C.x) * n - (ty - C.y) * c, d = 5.8 - abs(g); if (abs(f) < 17 && d > 0) { const z = ((X - C.x) * n - (Y - C.y) * c < 0 ? -1 : 1) * 5.8 - g; tx += n * z; ty -= c * z; } }
    const K = min(1, (st === "roule" ? 14 : 6) * dt), ox = m.x, oy = m.y; m.x += (tx - m.x) * K; m.y += (ty - m.y) * K; if (hyp(m.x - tx, m.y - ty) > 16) { m.x = tx; m.y = ty; m.f = null; } for (const C of [...carts.values(), ...foule.ranges]) if (!C.wheel && C.x != null) { const c = cos(C.h), n = sin(C.h), f = (m.x - C.x) * c + (m.y - C.y) * n, g = (m.x - C.x) * n - (m.y - C.y) * c; if (abs(f) < 10.6 && abs(g) < 4.2) { const z = ((X - C.x) * n - (Y - C.y) * c < 0 ? -1 : 1) * 4.2 - g; if (10.6 - abs(f) < abs(z)) { const e = (f < 0 ? -1 : 1) * 10.6 - f; m.x += c * e; m.y += n * e; } else { m.x += n * z; m.y -= c * z; } } } if (hyp(m.x - ox, m.y - oy) > .05) m.h = Math.atan2(m.y - oy, m.x - ox);
    foot ||= [m.x, m.y, FL + 2.2]; if (!m.f || (st !== "frotte" && hyp(m.f[0] - m.x, m.f[1] - m.y) < 1.6)) m.f = [...foot]; const kk = min(1, 16 * dt); for (let i = 0; i < 3; i++) m.f[i] += (foot[i] - m.f[i]) * kk; m.st = st;
    const bz = floorZ(X, Y); if (st === "gare") { m.top = [m.x - .9, m.y - 1.6, m.f[2] + 13]; return; }
    m.top = [X + fx * 2.3 - fy * .5, Y + fy * 2.3 + fx * .5, bz + 12.2]; const L = Math.hypot(m.top[0] - m.f[0], m.top[1] - m.f[1], m.top[2] - m.f[2]) || 1, up = (m.top[2] - m.f[2]) / L, at = (z) => { const d = clamp((z - m.f[2] + bz) / up, 3, 12.8); return m.f.map((v, i) => v + (m.top[i] - v) / L * d); }; a.grip = [at(8.2), at(11)];
  };

  /* ---------- Passer d'un support à l'autre ----------
     Personne ne traverse un matelas : la barrière descend, on vient au bord, on s'assoit une main de chaque côté, on pivote en levant les jambes,
     on se laisse aller en arrière sur ses mains ; et l'inverse pour se lever. D'un brancard à un lit, on est glissé, couché. Le support se lit à sa première lettre : L couché, S assis,
     F fauteuil roulant, D debout. Une suite d'étapes [genre, x, y, cap] ; la dernière rejoint la place, même si elle roule. */
  const passe = (a, k, X, Y, h, lit) => {
    const de = a.sup; if (de !== k) { a.sup = k; if (de && a.seen && !saut && a.al > .3 && (k === "D" || hyp(X - a.x, Y - a.y) < 34)) a.pas = etapes(a, de[0], k[0], X, Y, h, lit); else a.pas = null; }
    a.gl = null; const P = a.pas; if (!P) return false; if (saut) { a.pas = null; return false; }
    let q = P.l[P.i]; if (P.t === 0) { a.sx = a.sy = a.lx = a.ly = a.cx = a.cy = 0; P.x = a.x; P.y = a.y; P.z = a.zc ?? a.bedZ; P.T = q[0] === "va" ? hyp(q[1] - a.x, q[2] - a.y) / 15 : DUREE[q[0]]; }
    P.t += dt; const u = min(1, P.t / (P.T || .01)), e = q[0] === "glisse" ? ease(a.gl = clamp((P.t - .3) / 1.25, 0, 1)) : ease(u); a.ex = a.ey = 0; a.fixed = true; a.r = 0; a.lying = a.sitting = false; a.held = null; let x = q[1], y = q[2]; a.th = q[3];
    if (q[0] === "va") { if (P.T > .12) a.pose = "walk"; else a.pose = "idle"; if (P.T > .2) a.th = Math.atan2(q[2] - P.y, q[1] - P.x); }
    else if (q[0] === "tourne" || q[0] === "debout") a.pose = "idle";
    else if (q[0] === "bord") { a.pose = "sitEdge"; a.sitting = true; a.seatZ = P.lz + .15; a.turn = P.i > 1 ? 9 : 5; }
    // Assis en long : les jambes passent d'abord, le corps suit ; en se relevant, le buste d'abord.
    else if (q[0] === "pivote") { a.pose = "sitLong"; a.sitting = true; a.seatZ = P.lz + .3 * a.look.scale; x = X; y = Y; a.th = q[4] + wrap(h - q[4]) * ease((u - .15) / .8); a.turn = 40; }
    else if (q[0] === "releve") { a.pose = "sitLong"; a.sitting = true; a.seatZ = P.lz + .3 * a.look.scale; x = P.x; y = P.y; a.th = a.h; }
    else { x = X; y = Y; a.th = h; a.turn = 2.6; if (k[0] === "L") { a.lying = true; if (q[0] === "glisse") { a.bedZ = P.z + (a.bedZ - P.z) * e + 1.1 * sin(PI * e); } } else a.sitting = true; if (k[0] === "S" || k[0] === "F") a.turn = 7; }
    a.zc = a.bedZ; a.tx = P.x + (x - P.x) * (q[0] === "va" ? u : e); a.ty = P.y + (y - P.y) * (q[0] === "va" ? u : e);
    // Les mains : à plat sur le matelas, de part et d'autre du bassin ; derrière soi une fois les jambes montées.
    { const k = q[0], c = cos(a.h), n = sin(a.h), z = floorZ(a.tx, a.ty) + P.lz + .35, r = k === "bord" ? -.5 : -1.9, m = (l) => [a.tx + c * r - n * l, a.ty + n * r + c * l, z]; a.grip = k === "bord" || k === "releve" || (k === "pivote" && u > .2) || (k === "couche" && u < .4) ? [m(2.2), m(-2.2)] : k === "debout" && P.i && u < .4 ? a.grip : null; }
    for (const [C, d] of P.bar || []) (C.bl ??= [-9, -9])[d > 0 ? 1 : 0] = t + .3;
    if (u >= 1) { P.t = 0; if (++P.i >= P.l.length) { a.pas = null; a.zc = null; a.grip = null; } } return true;
  };
  const DUREE = { tourne: .26, bord: .6, pivote: .6, releve: .5, debout: .5, couche: .75, glisse: 1.55, assoit: .5, quai: .4 };
  const etapes = (a, de, k, X, Y, h, lit) => {
    const l = [], B = k === "L" ? (de === "F" ? { ...lit, f: 7.2 } : lit) : k === "F" && a.lit ? { ...a.lit, f: 7.2 } : a.lit, P = { l, i: 0, t: 0, lz: a.bedZ, bar: [] }; if (de === "D" && k === "D") return null;
    const barre_ = (L, x, y) => { if (L?.C) P.bar.push([L.C, (x - L.x) * sin(L.h) - (y - L.y) * cos(L.h)]); };      // la barrière de ce côté-là s'abaisse
    // Le bord du lit du côté où l'on est (ou là où l'on va) ; o : le cap de qui y est assis, dos au lit.
    const bord = (x, y, dx = 0, dy = 0) => { const ux = cos(B.h), uy = sin(B.h), d = (x - B.x) * uy - (y - B.y) * ux < 0 ? -1 : 1, at = (m) => [B.x + ux * B.f + uy * d * m, B.y + uy * B.f - ux * d * m], o = Math.atan2(-ux * d, uy * d); return { assis: ["bord", ...at(B.hw - 1.6), o], bas: at(B.hw + 2), o }; };
    if (de === "L" && k === "L") { barre_(a.lit, X, Y); barre_(lit, a.x, a.y); l.push(["glisse"]); return P; }
    // En fauteuil, on se transfère d'une assise à l'autre, à la force des bras.
    if (a.look.trait === "fauteuil" && B && (de === "F" || k === "F") && (de === "L" || k === "L")) { const q = bord(k === "F" ? X : a.x, k === "F" ? Y : a.y); barre_(B, q.bas[0], q.bas[1]); if (k === "F") l.push(["releve"], q.assis, ["assoit"]); else l.push(q.assis, ["pivote", X, Y, h, q.o], ["couche"]); return P; }
    if (de === "L") { const q = bord(X ?? a.lit.x + sin(a.lit.h) * 9, Y ?? a.lit.y - cos(a.lit.h) * 9); barre_(B, q.bas[0], q.bas[1]); l.push(["releve"], q.assis, ["debout", q.bas[0] + (k === "F" ? 2 * cos(B.h) : 0), q.bas[1] + (k === "F" ? 2 * sin(B.h) : 0), q.o]); }
    else if (de !== "D") l.push(["debout", a.x + cos(a.h) * 3.4, a.y + sin(a.h) * 3.4, a.h]);
    if (k === "D") return P;
    if (k === "L") { const q = bord(a.x, a.y); barre_(B, q.bas[0], q.bas[1]); l.push(["va", ...q.bas, q.o], ["tourne", ...q.bas, q.o], q.assis, ["pivote", X, Y, h, q.o], ["couche"]); return P; }
    const x = X + cos(h) * 4, y = Y + sin(h) * 4; l.push(["va", x, y, h], ["tourne", x, y, h], ["assoit"]); return P;
  };

  /* ---------- La salle d'attente ----------
     On mange à l'heure des repas, on tricote, on rit avec le voisin ; la nuit, on s'endort sur son épaule. a.salon : la pose choisie. */
  const voisin = (a) => { for (const b of all) if (b !== a && b.sitting && !b.lying && !b.porte && b.tx != null && abs(b.ty - a.ty) < 1.5 && abs(abs(b.tx - a.tx) - 6.2) < .4) return b; return null; };
  const salon = (a, faim, nuit) => {
    const k = Math.floor(t / 15), u = h1(k + a.seed * 11); a.salon = null; if (a.look.kid) return false; const v = voisin(a);
    if (v && (v.calme || v.own) && !v.look.kid) { const g = h1(k * 3.3 + Math.round(a.tx + v.tx)); if (nuit && g < .5) { a.salon = a.tx < v.tx === g < .25 ? "sitEpaule" : "sitSleep"; return true; } if (!nuit && g < .3) { a.salon = "sitVoisin"; return true; } }
    if (faim && u < .4) a.salon = "sitMange"; else if (a.look.old && a.f && !nuit && u < .8) a.salon = "sitTricote"; return !!a.salon;
  };
  /** Assis pour de bon : le canapé, le banc, la chaise. */
  const assis = (a, x, y, h, z) => { place(a, x, y, h, 30); a.fixed = a.sitting = true; a.seatZ = z; a.r = 1.4; };

  /* ---------- Les patients ---------- */
  const ux_ = (a) => cos(a.th ?? a.h), uy_ = (a) => sin(a.th ?? a.h);
  const scanX = (q) => { const p = q.busy, u = p ? clamp((now - p.scanT) / (p.scanM || 1), 0, 1) : 0, k = p ? min(ease(u / .14), ease((1 - u) / .12)) : 0; return q.bed[0] + (q.tube - q.bed[0]) * k * (1 - .16 * (.5 + .5 * sin(u * 40)) * (u > .2 && u < .85 ? 1 : 0)); };
  const patient = (p, a) => {
    const i = p.info, sg = SIGNS[i.motif] || {}, F = p.fl || {}, ok = F.soin || p.done, mx = (a.maux ??= malDe(i.motif, dit(i))), fa = a.look.trait === "fauteuil" && !p.old, tenu = a.tenu, mine = !ok && !p.old && !p.belly && p.baby == null, R = ok && !p.old && (sg.after || p.done) ? (a.sortie ??= repart(i.motif, h1(a.seed * 5.7), a.look)) : null, gv = gravVue(p), rude = mine && (gv >= 3 || /^(souffle|colique|nausee|ventre|avc|angoisse|coeur|choc|pressee|hypo|epaule|cotes|contraction)$/.test(mx.mal)), day = (S.garde.start + now) % 1440, nuit = day > 1290 || day < 420, heure = day / 60, faim = (heure >= 12 && heure < 14) || (heure >= 19 && heure < 21), add = []; a.tenu = false; a.nait = a.park = null; a.act.moue = 0; if (fa) a.ch ??= { x: a.x, y: a.y, h: a.h, al: 0, wd: 0 }; a.fixed = a.sol = a.gown = a.cover = a.lying = a.on = a.sitting = a.sleeping = false; a.held = null; a.r = a.look.kid ? 1.9 : 2.4; a.doing = p.doing || a.doing || "";
    if (!p.old) { if (sg.add && !(ok && sg.after)) add.push(...sg.add); if (p.known && sg.iao && !ok) add.push(...sg.iao); if (mine && mx.add) add.push(...mx.add.filter((n) => n !== "haricot" || !p.moving)); if (mine && (p.worse || gv > 3)) add.push("sueur", "cernes"); if (R) add.push(...R.add); else if (ok && sg.after) add.push(...sg.after); if (a.look.old && !R && !p.bed && a.seed < .3 && !sg.chair) add.push("cane"); } if (F.bilan && !p.done) add.push("catheter"); if (p.belly || (mine && mx.ventre)) add.push("belly"); if (fa) for (let j = add.length; j--; ) if (/^(crutches|cane|caneG|rollator)$/.test(add[j])) add.splice(j, 1);
    // Une couverture de survie pour ceux que l'on a sortis du froid, de la fumée ou d'une carcasse.
    if (mine && !F.bilan && (/^(incendie|verglas|carambolage|car)$/.test(decor) || i.cause === "car") && h1(a.seed * 3.9) < .4) add.push("survie");
    // Un enfant pleure, puis se calme ; les autres souffrent chacun à leur façon.
    const larmes = mine && a.look.kid && i.age < 9 && h1(Math.floor(t / 8) + a.seed * 9) < .5; if (larmes) add.push("larmes"); a.act.mal = !mine ? null : larmes ? "pleure" : mx.mal; if (p.belly && p.st !== "lit") a.act.mal = "contraction"; if ((decor === "canicule" || rares.est("canicule")) && !a.act.mal && !p.old && h1(a.seed * 7 + Math.floor(t / 12)) < .3) a.act.mal = "chaud"; a.act.canne = add.includes("caneG"); a.teint = mine || a.tk ? mx.teint : null; a.tk = clamp((a.tk || 0) + (mine ? .8 : -.12) * dt, 0, 1); if (a.adieu > 0) a.adieu -= dt; else a.arret = null;
    const acts = p.acts?.state === "doing" ? p.acts : null, by = acts?.by && folk.get("s" + acts.by.id); a.add = add; a.turn = 0; const z_ = acts?.kind === "soin" ? zoneDe(p) : null, G_ = by?.geste;
    a.act.reac = by && by.prise && !by.pas2 && REPOND.test(G_) ? G_ : null; if (G_) a.act.sync = by.act.sync;
    // Ce que l'on pose sur lui se construit pendant le soin : c'est ce avec quoi il repartira.
    if (z_ && by && (sg.after || !i.hosp)) { const f = clamp((now - acts.t1) / (acts.dur || 1), 0, 1); if (f > .45) { const r0 = (a.sortie ??= repart(i.motif, h1(a.seed * 5.7), a.look)); a.nait = { l: r0.add.filter((n) => POSE_FAITE.test(n) && !add.includes(n)), e: ease((f - .45) / .17), poudre: G_ === "platre" }; } }
    // Le moteur le fait passer d'un support à l'autre en un instant ; on commence donc un peu avant, dès que tout le monde est en place.
    let bed = p.bed, c = p.cart, lie = p.lie, C, k, X, Y, H_, lit = null; const T = acts, perdu = /cherche la sortie|retourne dans sa chambre/.test(p.doing || "") && !p.bed;
    // Il est tombé : on le trouve par terre, au pied de son lit.
    if (bed && /^est tombé/.test(p.doing || "")) { a.fixed = a.lying = a.on = true; a.r = 0; a.bedZ = .5; a.gown = a.sol = true; a.pose = "lieHurt"; a.act.mal = "dos"; a.drip = false; const h = bed.mod.v ? S_ : 0; X = bed.bed[0] + (h ? 19 : 0); Y = bed.bed[1] + (h ? 0 : 19); if (!passe(a, "Lsol", X, Y, h, a.lit)) place(a, X, Y, h, 120); return; }
    // La colère : debout devant sa chaise, et tout le hall l'entend.
    if (p.col && p.sit && !p.mv && !fa) { a.act.mal = null; a.act.moue = 1; if (passe(a, "D")) return; place(a, p.sit.pos[0], p.sit.pos[1] + 6.4, S_, 20); a.fixed = true; a.pose = acts ? "talk" : "angry"; if (acts && by) faceTo(a, by.tx, by.ty); if (!acts && !(a.bubble?.until > tr - 3) && h1(Math.floor(tr)) < .3) murmure(a, COLERE, 2.4, "bad"); return; }
    if (perdu) { a.gown = true; a.act.mal = "perdu"; add.push("bracelet"); }
    if (T && T.wheel && !c) { const l = T.place.chair || T.place.pat, o = quais.get(l), [x, y] = endOf(l); bed = null; lie = false; C = { x: x + (o ? o[0] : 0), y: y + (o ? o[1] : 0), h: o ? o[2] : l.h }; }
    else if (T && bed && (T.kind === "move" || T.kind === "back")) { const z = T.kind === "back" ? c : S.carts.find((q) => q.at === bed.side && !q.mv && !q.pro); if (z && z.at === bed.side) { c = z; bed = null; } }
    else if (T?.kind === "move" && c && !c.mv && T.dest.side && c.at === T.dest.side) bed = T.dest;
    else if (c?.pro && !c.mv && p.place?.side && c.at === p.place.side && p.place.cartOf) c = p.place.cartOf;
    else if ((p.done && c && p.st === "box" && !p.moving) || (bed && p.doing === "rentre à la maison")) { bed = c = null; lie = false; k = "D"; }
    C ||= c && carts.get(c.id);
    // Un bébé ne marche pas : on le porte. Le parent prend sa place dans le couloir, sur le siège, devant l'infirmière.
    const bras = (i.porte || i.age < 2) && !p.old && !bed && !C && p.st !== "lit"; if (bras !== !!a.porte) { a.porte = bras; a.pas = a.zc = null; if (a.seen && !saut) a.al = min(a.al, .3); }
    if (bras) { a.sup = null; a.r = 0; a.fixed = true; a.pose = "idle"; a.seatZ = 4.5; a.sitting = !!p.sit && !p.mv; if (p.mv) { follow(a, p, 7); a.mene = "marche"; } else if (p.sit) { place(a, p.sit.pos[0], p.sit.pos[1] + .5, S_, 120); a.mene = "assis"; } else { stand(a, p.at); a.mene = "debout"; } return; }
    if (fa && (bed || lie) && /^(box|sauv)$/.test(p.place?.kind)) { const [x, y] = p.place.bed; a.park = [x - 9.8, y + 14.5, S_]; }      // sur son carré bleu, au pied du lit
    if (bed || (lie && C)) {
      let x, y, h, z; if (bed) { [x, y] = bed.bed; h = bed.h; z = bed.z; if (bed.tube != null && bed.busy === p) x = scanX(bed); lit = { x: bed.bed[0], y: bed.bed[1], h, hw: bed.tube != null ? 2.4 : { radio: 3, bloc: 2.6 }[bed.kind] || 4.4, f: 4 }; } else { x = C.x + cos(C.h) * .5; y = C.y + sin(C.h) * .5; h = C.h; z = C.pro ? 6.4 + (C.dz || 0) : 6.6; lit = { x, y, h, hw: 3.1, f: 6.4, C }; }
      a.fixed = a.lying = a.on = true; a.r = 0; k = bed ? "L" + bed.id : "L" + C.c.id; X = x; Y = y; H_ = h; a.bedZ = z; a.gown = p.old || p.inn || (gv > 1 && !!(F.bilan || F.rea)) || p.st === "bloc" || p.st === "lit"; a.cover = p.cardiac ? false : bed ? bed.kind !== "radio" && bed.kind !== "bloc" : a.gown;
      const u = h1(Math.floor(t / 13 + a.seed * 5) + a.seed), out = (sg.out_ && !p.stable && p.st !== "lit" && !p.old) || p.cardiac || p.st === "bloc" || p.bed?.kind === "reveil";
      const crise = i.motif === 27 && gv > 2 && mine && !F.exam && t - (p.crise ??= t) < 8.5; if (crise) a.act.sync = t - p.crise; a.pose = crise ? "lieCrise" : tenu && !acts && !out ? "lieArm" : z_ && G_ && G_ !== "talk" && !out ? (z_ === "main" ? "lieMain" : z_ === "bras" ? (G_ === "reduit" ? "lieTire" : "lieBras") : z_ === "tete" ? "lie" : "lieArm") : out ? "lieOut" : bed && (bed.tube != null || bed.kind === "radio") ? "lie" : p.belly && p.st === "lit" ? "lieLabor" : p.baby != null && now - p.baby < 30 ? "lieBaby" : acts ? (["exam", "syn", "lit", "bell"].includes(acts.kind) ? "lieTalk" : "lieArm") : sg.hurt && !ok && !p.old ? "lieHurt" : p.moving ? "lie" : p.inn ? (!p.bell && u < (nuit ? .93 : .38) ? "lieSleep" : a.visit ? "lieTalk" : u < .6 ? "lieRead" : u < .78 ? "liePhone" : "lie") : sg.sleepy || (p.wait > 25 && u < .4) ? "lieSleep" : u < .35 && gv < 3 ? "liePhone" : "lie";
      if (a.pose === "lieRead") add.push("paper"); if (a.pose === "liePhone") add.push("phone"); a.sleeping = a.pose === "lieSleep"; a.act.cpr = p.cpr && t - p.cpr < .3; if (a.act.cpr) a.act.sync = p.syn; if (out) a.act.moue = 1; const q = by || a.visit; if (q) a.act.toward = (q.tx - a.tx) * uy_(a) - (q.ty - a.ty) * ux_(a) > 0 ? -1 : 1;
      const mon = p.bed ? p.bed.mon : p.place?.mon && !p.moving; if (mon && (p.old || F.bilan || F.rea || p.st === "bloc" || p.bed?.kind === "reveil")) add.push("electrodes"); if (p.cardiac || (gv === 4 && p.place?.kind === "sauv") || p.st === "bloc" || (p.old && p.bed?.mod.sorte === "rea")) add.push("oxygen"); if (p.old || F.bilan) add.push("bracelet"); a.drip = !!((F.bilan && (i.bio || gv > 1)) || F.rea);
    } else if (C) { a.fixed = a.sitting = a.on = true; a.r = 0; k = "F"; X = C.x + cos(C.h) * .6; Y = C.y + sin(C.h) * .6; H_ = C.h; a.pose = "ride"; a.seatZ = 4.7; a.gown = p.old; }
    // Son fauteuil à lui : il roule, il s'arrête devant le banc, et il s'y transfère seul depuis le brancard.
    else if (fa && (p.mv || !p.sit?.rec) && p.place?.kind !== "kine") {
      const [x, y] = p.mv ? [a.ch.x, a.ch.y] : p.sit ? [p.sit.pos[0], p.sit.pos[1] + 6.2] : endOf(p.at); a.park = [x, y, S_]; if (passe(a, "Fsoi", x, y, S_)) return; a.fixed = !p.mv; a.sitting = true; a.r = 3.2; a.seatZ = 4.7;
      if (p.mv) { follow(a, p, 7); a.pose = "propulse"; if (R && p.done && !a.salue && a.seen && !saut) { a.salue = true; murmure(a, ADIEU, 2.4, "good"); } }
      else { place(a, x, y, p.sit ? S_ : p.done ? .8 : p.at.h, 30); a.pose = acts || larmes || rude ? "ride" : pick(a, 3, 14, ["ride", "sitPhone", "ride", "sitRead"]); if (a.pose === "sitPhone") add.push("phone"); if (a.pose === "sitRead") add.push("paper"); if (acts?.kind === "tri") add.push("cuff"); if (by) a.act.toward = by.tx > a.tx ? -1 : 1; } return; }
    else if (p.mv) { k = "D"; if (passe(a, k)) return; follow(a, p, 7); a.pose = R ? R.pas : mine ? mx.pas || sg.walk || "walk" : perdu ? "petit" : "walk"; if (a.pose === "walk" && add.includes("cane")) a.pose = "canne"; a.held = p.belly ? null : R ? R.tient : mine && !mx.mal ? sg.hold : null;
      // Au moment de partir : un merci, un regard à son plâtre, un essai de béquilles. Puis on y va.
      if (R && p.done && !a.salue && a.seen && !saut) { a.salue = true; if (R.geste && a.look.trait !== "canne") { a.adieu = R.geste === "essaie" ? 1.7 : 1.5; a.arret = null; const l = R.geste === "essaie" ? BEQUILLE : R.geste === "admire" ? PLATRE : ADIEU; murmure(a, l, 2.4, "good"); } }
      if (a.adieu > 0 && R) { a.pose = R.geste; let m = 16, w = null; for (const z of folk.values()) if (z.s && z.tx != null && !z.s.mv) { const d = hyp(z.x - a.x, z.y - a.y); if (d < m) { m = d; w = z; } } if (w) faceTo(a, w.x, w.y); a.fixed = true; } }
    else if (p.sit && k !== "D") {
      a.fixed = true; a.r = 1.4; a.seatZ = p.sit.z; const rec = p.sit.rec;
      if (p.place?.kind === "kine" && p.act) { const B = p.place.mod.spots, y0 = B.bars.in[2][1] - 2, y1 = B.end.in[2][1], u = (t * .045 + a.seed) % 1, d = u < .46 ? u / .46 : u < .5 ? 1 : u < .96 ? 1 - (u - .5) / .46 : 0; if (passe(a, "D")) return; place(a, B.bars.in[2][0], y0 + (y1 - y0) * d, u < .48 || u > .98 ? N : S_, 60); a.pose = (u > .46 && u < .5) || u > .96 ? "idle" : "walk"; a.held = "bars"; return; }
      a.sitting = true; k = "S" + p.sit.pos; X = p.sit.pos[0]; H_ = S_; Y = p.sit.pos[1] + (rec ? -1.8 : { consult: -1.1, kine: 8.4 }[p.place?.kind] || (a.look.kid ? 1.1 : .5));
      if (by) a.act.toward = (by.tx - a.tx) * uy_(a) - (by.ty - a.ty) * ux_(a) > 0 ? -1 : 1; else { const v = voisin(a); a.act.toward = v && v.tx > a.tx ? -1 : 1; }
      if (mine && !acts && !rude && !larmes && !p.belly && p.wait > 3 && h1(Math.floor(t / 22) + a.seed * 3) < .35) a.act.mal = null;      // un répit : il oublie un moment son mal
      a.calme = !acts && !rude && !rec && !a.act.mal && p.place?.kind !== "consult"; a.pose = acts ? (rec ? "recline" : acts.kind === "tri" || acts.kind === "plug" ? "sitArm" : by && REPOND.test(G_) ? "sit" : "sitTalk") : a.calme && salon(a, faim, nuit) ? a.salon : !rec && !a.look.kid && (!a.act.mal || i.motif === 5 || i.motif === 12) && (sg.cough || decor === "pollen" || decor === "grippe" || rares.est("grippe")) && h1(Math.floor(t / 12) + a.seed * 3) < .3 ? "sitEternue" : rec ? pick(a, 2, 16, ["recline", "reclineSleep", "recline"]) : p.wait > 40 && h1(Math.floor(t / 14) + a.seed) < .4 ? "sitTap" : rude ? pick(a, 3, 14, mx.mal === "souffle" || mx.mal === "avc" ? ["sit"] : ["sit", "sit", "sitSlump", "sit", "sitCoudes"]) : mine && a.act.mal ? pick(a, 3, 14, ["sit", "sit", "sitWatch", "sit", "sitPhone"]) : pick(a, 3, 14, nuit ? ["sit", "sitSleep", "sitSleep", "sitPhone", "sitCoudes", "sitEtire"] : a.look.kid ? ["sit", "sit", "sitPhone", "sitWatch"] : a.look.old ? ["sit", "sitSleep", "sitRead", "sit", "sitWatch"] : ["sit", "sitPhone", "sitCross", "sitRead", "sitWatch", "sit", "sitEtire", "sitCoudes", "sitPhone"]);
      a.sleeping = /Sleep/.test(a.pose); if (mine && !mx.mal && sg.hold && /^(sit|sitWatch)$/.test(a.pose)) a.held = sg.hold; if (a.pose === "sitPhone") add.push("phone"); if (a.pose === "sitRead") add.push("paper"); if (acts?.kind === "tri") add.push("cuff"); if (acts?.kind === "tri" && p.ecgT) add.push("electrodes"); if (rec) add.push("bracelet"); if (a.pose === "sitMange") add.push("snack"); if (a.pose === "sitTricote") add.push("tricot"); if (a.look.enceinte && a.calme && /^(sit|sitWatch)$/.test(a.pose)) a.held = "belly_";
    } else { k = "D"; if (passe(a, k)) return; stand(a, p.at); a.pose = p.act && !p.old ? "talk" : rude ? "idle" : p.wait > 30 ? pick(a, 4, 9, ["cross", "montre", "idle", "baille"]) : pick(a, 4, 11, ["idle", "idle", "montre", "idle"]); if (mine && !mx.mal && sg.hold) a.held = sg.hold; if (R?.tient && a.pose === "idle") a.held = R.tient;
      // Debout après le lit : il se tourne vers nous, s'étire, regarde son plâtre. L'enfant qui attend trop tire la manche.
      if (p.done && !p.act && !p.old && !saut) { a.th = .8; a.fixed = true; if (!add.includes("crutches") && !a.held) a.pose = R?.add.some((n) => /^(cast|bandHand)/.test(n)) ? "admire" : h1(a.seed * 9.1) < .6 ? "etireDos" : "idle"; }
      else if (a.look.kid && !rude && !a.porte && p.wait > 8 && a.par && Math.floor(t / 6 + a.seed * 4) % 3 === 0) { a.pose = "tiremanche"; a.held = null; a.act.toward = (a.par.x - a.x) * uy_(a) - (a.par.y - a.y) * ux_(a) > 0 ? -1 : 1; } }
    if (k !== "D") { if (!passe(a, k, X, Y, H_, lit)) { place(a, X, Y, H_, 120); if (C && !bed) { a.ex *= .8; a.ey *= .8; a.h = a.th; } } a.lit = lit; if (a.pas) { a.cover = false; a.on = false; } }
    if ((sg.cough || R?.add.includes("mouchoir")) && !p.old && !(ok && !R) && a.pose !== "lieOut" && a.act.cough <= 0 && h1(Math.floor(t * 1.3) + a.seed * 9) < .03) a.act.cough = 1.1;
  };
  /** Où la salle met celui qui accompagne : m.spots.parent, une place après l'autre. */
  const lieuParent = (q) => { if (!q) return null; if (q.parent?.in) return q.parent; const l = q.mod?.spots?.parent; if (!l) return null; const i = q.mod.m.places.findIndex((z, i) => q.id === q.mod.id + i), v = Array.isArray(l) ? l[i] : l.in ? (i ? null : l) : l[i]; return v?.in ? v : null; };
  // Un enfant n'est jamais seul : son adulte marche un pas devant, s'assoit à côté de lui, lui tient la main au box, et porte le bébé.
  const adulte = (i, autre = false) => {
    const q = i.adulte, o = typeof q === "object" && q ? q : {}, d = typeof q === "string" ? q : o.qui || o.lien || "", f = autre !== !!(o.f ?? (/mère|tante|maman/i.test(d) ? true : /père|oncle|papa/i.test(d) ? false : i.seed % 2 < 1)), age = (o.age ?? (/grand/i.test(d) ? 68 : 30 + Math.floor(12 * h1(i.seed * 1.9)))) + (autre ? 3 : 0);
    for (let j = 0; ; j++) { const L = lookOf(i.seed * 3.3 + 7 + j * 11.7 + (autre ? 53 : 0), { age, f, vie: true, nuit: soir(), decor }); if (!L.trait || L.trait === "signe" || j > 9) return actor("par", L, h1(i.seed + (autre ? .7 : 0)), { nom: "", own: true, fond: .4, f }); }
  };
  const parent = (p, a) => {
    const b = a.par || (a.par = adulte(p.info)), ux = cos(a.h), uy = sin(a.h), C = p.cart && carts.get(p.cart.id), larmes = a.act.mal === "pleure", P = p.sit?.pos, tri = P && p.tq?.sit === P; b.key = "par" + p.id; b.doing = "accompagne " + p.nom; b.add = []; b.held = b.grip = b.face = b.bebe = null; b.fixed = b.sitting = b.sleeping = false; b.r = 2.4; b.turn = b.ox = b.oy = 0; b.tenait = b.prise; b.prise = false; b.act.moue = larmes || gravVue(p) > 2 ? 1 : 0; b.al1 = min(1, (b.al1 ?? (ready ? 0 : 1)) + 2.5 * dt); b.al = p.gone ? a.al : b.al1;
    // Le tout-petit est dans ses bras : c'est lui qui suit le chemin, qui s'assoit, qui attend debout en le berçant.
    if (a.porte) { b.bebe = a; if (a.mene === "assis") { if (passe(b, "S" + P, a.tx, a.ty, S_)) return b; assis(b, a.tx, a.ty, S_, p.sit.z); b.pose = "sitBerce"; } else { if (passe(b, "D")) return b; place(b, a.tx + a.ex, a.ty + a.ey, a.th, b.mene === a.mene ? 18 : 2); b.mene = a.mene; b.fixed = a.mene === "debout"; b.pose = a.mene === "marche" ? "porter" : "berce"; } return b; }
    const q = P && !tri && !p.mv && siege(b, p); if (q) { if (passe(b, "S" + q, q[0], q[1] + .5, S_)) return b; assis(b, q[0], q[1] + .5, S_, 4.5); b.act.toward = a.tx > b.tx ? -1 : 1; b.pose = larmes ? "sitTalk" : pick(b, 1, 12, soir() ? ["sitSleep", "sit", "sitPhone", "sitTalk"] : ["sitTalk", "sit", "sitPhone", "sitVoisin", "sitRead", "sitCoudes"]); if (b.pose === "sitPhone") b.add = ["phone"]; if (b.pose === "sitRead") b.add = ["paper"]; b.sleeping = b.pose === "sitSleep"; return b; }
    if (!(p.bed || C) && passe(b, "D")) return b;
    if (p.bed || C) {
      if (C && C.v > .5) { if (passe(b, "D")) return b; if (C.pro) { const d = C.crew?.length === 3 ? 27 : 21.5; place(b, C.x + ux * d - uy * 2, C.y + uy * d + ux * 2, C.h + PI, 14); b.pose = "walk"; return b; } place(b, C.x + ux * 5 - uy * 7.2, C.y + uy * 5 + ux * 7.2, C.wheel || C.rev ? C.h : C.h + PI, 14); b.pose = "walk"; return b; }
      const pl = lieuParent(p.place), seul = a.lying && !a.pas && !p.act && !p.moving && !S.staff.some((s) => s.cur?.p === p), vient = seul && Math.floor(t / 14 + b.seed * 2) % 3 === 1;
      if (pl?.pos && !vient) { if (passe(b, "S" + pl.pos, pl.pos[0], pl.pos[1], pl.h)) return b; assis(b, pl.pos[0], pl.pos[1], pl.h, pl.z ?? 4.5); b.act.toward = 1; b.regard = { x: a.x, y: a.y, t0: 0, f: t + .3 }; b.pose = larmes ? "sitTalk" : pick(b, 1, 10, seul ? ["sitTalk", "sit", "sitPhone", "sitCoudes"] : ["sit", "sitVoisin", "sitCoudes"]); if (b.pose === "sitPhone") b.add = ["phone"]; return b; }
      if (passe(b, "D")) return b; const c = pl ? endOf(pl) : a.tx - 6.2 - (p.place?.mod.x ?? -99) > 4.4 ? [a.tx - 6.2, a.ty + 8.5] : [a.tx - 3.4, a.ty + 13.4]; place(b, c[0], c[1], pl?.h ?? E); faceTo(b, a.tx, a.ty - 2); b.pose = pick(b, 1, 8, ["listen", "talk", "idle"]); b.ox = b.oy = 0;
      // Personne au chevet : il s'approche et lui prend la main.
      if (seul && uy > .7 && (pl ? vient : Math.floor(t / 14 + b.seed * 2) % 3) && c[0] < a.tx - 4 && abs(c[1] - a.ty) < 12) tenir(b, a, a.tx - 5.3 - c[0], a.ty + .2 - c[1]);
    } else if (P) { const [X, Y] = P, z = tri && endOf(p.tq.ide)[0]; if (!z) place(b, X - 1.5, Y + 6.4, N); else if (z > X) place(b, X - 5.6, Y + 1.6, E); else place(b, X + 5.6, Y - 1.8, O); faceTo(b, a.tx, a.ty); b.pose = larmes ? "talk" : pick(b, 1, 9, ["idle", "talk", "read"]); if (b.pose === "read") b.add = ["phone"]; }
    else { pister(a); const f = p.mv && !H.hall(a.tx, a.ty) ? 0 : 1, kv = ux * ux > uy * uy ? -2.7 : 1.5; b.cote = (b.cote ?? f) + (f - (b.cote ?? f)) * min(1, 4 * dt); b.kv = (b.kv ?? kv) + (kv - (b.kv ?? kv)) * min(1, 3 * dt); const c = b.cote, l = 4.6 * c, k = 4.9 + (b.kv - 4.9) * c; let X = a.tx + a.ex + uy * l - ux * k, Y = a.ty + a.ey - ux * l - uy * k, cap = a.th; if (p.mv) { const q = derriere(a, 5.2); if (q) { X = q[0] + (X - q[0]) * c; Y = q[1] + (Y - q[1]) * c; if (c < .5) cap = q[2]; } else if (c < .5 && b.tx != null && hyp(b.tx - X, b.ty - Y) < 26) { X = b.tx; Y = b.ty; } } place(b, X, Y, cap, 24); b.pose = p.mv ? "walk" : larmes ? "reconforte" : "talk"; b.act.toward = (a.x - b.x) * sin(b.h) - (a.y - b.y) * cos(b.h) > 0 ? -1 : 1; }
    return b;
  };
  // Le deuxième parent : à côté en salle, un pas derrière dans le couloir. Au box, il se tient au pied du lit tant que rien n'y roule ; à l'examen, il garde son siège, ou sort du champ.
  const second = (p, a) => {
    const b = (a.par2 ??= adulte(p.info, true)), P = p.sit?.pos, marche = p.mv && !p.bed && !p.cart, z = P && !p.mv && p.tq?.sit !== P ? siege(b, p) : null, garde = !z && !marche && !p.gone && b.place_ && !S.pts.some((q) => q !== p && !q.gone && (q.sit?.pos === b.place_.pos || q.seat === b.place_ || q.mv?.to === b.place_.loc)), q = z || (garde ? b.place_.pos : null), box = !q && !marche && !p.gone && !p.done && a.lying && !a.pas && !p.moving && !p.old && p.place?.kind === "box" && !S.open.some((T) => (T.kind === "move" || T.kind === "back") && T.p === p && T.state !== "queued"); if (marche) b.place_ = null;
    b.key = "deux" + p.id; b.doing = "accompagne " + p.nom; b.add = []; b.held = b.grip = b.face = b.bebe = null; b.fixed = b.sitting = b.sleeping = false; b.r = 2.2; b.turn = b.ox = b.oy = 0; b.tenait = b.prise; b.prise = false; b.act.moue = gravVue(p) > 2 ? 1 : 0; const la = q || marche || box; b.al = p.gone ? min(b.al, a.al) : clamp(b.al + (la ? 2.5 : -4) * dt, 0, 1); if (!la) { if (b.tx != null && b.al > .02) { b.fixed = true; b.pose = "idle"; } else { b.tx = null; b.sup = b.pas = null; } return b; }
    if (q) { if (passe(b, "S" + q, q[0], q[1] + .5, S_)) return b; assis(b, q[0], q[1] + .5, S_, 4.5); b.act.toward = a.tx > b.tx ? -1 : 1; b.pose = pick(b, 5, 12, soir() ? ["sit", "sitSleep", "sitCoudes"] : ["sit", "sitPhone", "sitTalk", "sitCoudes"]); if (b.pose === "sitPhone") b.add = ["phone"]; b.sleeping = b.pose === "sitSleep"; return b; }
    if (box) { if (passe(b, "D")) return b; place(b, a.tx + (a.par?.tx > a.tx - 4.5 && a.par?.ty > a.ty + 11 ? 2.6 : -1.2), a.ty + 13.4, N); b.fixed = true; b.pose = pick(b, 5, 9, ["listen", "idle", "cross", "talk"]); faceTo(b, a.tx, a.ty); return b; }
    if (passe(b, "D")) return b; const ux = cos(a.th ?? a.h), uy = sin(a.th ?? a.h); const r = derriere(a, 10); if (r) place(b, r[0], r[1], r[2], 16); else if (b.tx != null && hyp(b.tx - a.tx, b.ty - a.ty) < 30) place(b, b.tx, b.ty, a.th, 16); else place(b, a.tx + a.ex - ux * 9.5 - uy * 1.5, a.ty + a.ey - uy * 9.5 + ux * 1.5, a.th, 16); b.pose = "walk"; return b;
  };
  /** Le point du chemin où il est passé, d derrière lui : qui le suit prend les mêmes portes et contourne les mêmes meubles. */
  const pister = (a) => { const T = (a.piste ??= []), x = a.tx + a.ex, y = a.ty + a.ey, q = T.at(-1), l = q ? hyp(q[0] - x, q[1] - y) : 9; if (l > 20) T.length = 0; if (l > .8) { T.push([x, y]); if (T.length > 24) T.shift(); } }, derriere = (a, d) => { const T = a.piste || []; let x = a.tx + a.ex, y = a.ty + a.ey; for (let k = T.length - 1; k >= 0; k--) { const [u, v] = T[k], l = hyp(u - x, v - y); if (l < .01) continue; if (l >= d) return [x + (u - x) * d / l, y + (v - y) * d / l, Math.atan2(y - v, x - u)]; d -= l; x = u; y = v; } return null; };
  // Tenir la main de quelqu'un : sa vraie main droite, que l'on va chercher du côté ouest du lit.
  const tenir = (b, w, ox, oy) => { const v = w.body.mains; if (!v || abs(sin(w.h)) < .5) return; b.ox = ox; b.oy = oy; w.tenu = true; b.pose = "listen"; if (b.pas2 || abs(b.lx - ox) + abs(b.ly - oy) > 1) return; b.th = E; b.pose = "tient"; b.add = []; prendre(b, [v[3] - .3, v[4] - .4, v[5] + .1], [v[3] - .2, v[4] + .4, v[5] + .6]); };
  // Le siège libre à côté de l'enfant ; si le moteur y envoie quelqu'un, l'adulte se relève.
  const siege = (b, p) => { const L = H.byId.hall.seats, me = L.find((q) => hyp(q.pos[0] - p.sit.pos[0], q.pos[1] - p.sit.pos[1]) < .5); if (!me) return null; const pris = (q) => S.pts.some((z) => z !== p && !z.gone && (z.sit?.pos === q.pos || z.seat === q || z.mv?.to === q.loc)) || pars.some((z) => z !== b && z.place_ === q) || extra.some((z) => z.sup === "S" + q.pos), c = L.filter((q) => q.row === me.row && abs(q.i - me.i) === 1 && !pris(q)); b.place_ = c.includes(b.place_) ? b.place_ : c[0] || null; return b.place_?.pos || null; };

  /* ---------- Se céder le passage ----------
     Le moteur ne sait pas que deux brancards se croisent. Au départ d'un trajet, on cherche donc quand rouler et quand attendre pour ne
     traverser personne, en arrivant à l'heure dite : on patiente derrière, on se serre vers le mur, on presse le pas ensuite. Une petite
     programmation dynamique, une fois par trajet, et seulement si le chemin tout droit gêne quelqu'un. */
  const GAB = (C, roule) => (C.wheel ? [-8.2, 4.2, 2.8] : [-9.8, C.crew && roule ? 19 : roule || C.crew ? 14.6 : 9.8, 3.5]), TRANCHE = .22, RETARD = 64, AVANCE = 12;
  /** Deux rectangles tournés se touchent-ils ? p, q : [x, y, cap] ; g, h : [devant, derrière, demi-largeur]. */
  const touche = (p, g, q, h) => {
    const a = (g[0] + g[1]) / 2, b = (h[0] + h[1]) / 2, la = (g[1] - g[0]) / 2, lb = (h[1] - h[0]) / 2, c = cos(p[2]), s = sin(p[2]), C = cos(q[2]), Q = sin(q[2]), dx = q[0] + b * C - p[0] - a * c, dy = q[1] + b * Q - p[1] - a * s; if (dx * dx + dy * dy > (la + lb + 5) ** 2) return false;
    const k = abs(c * C + s * Q), z = abs(c * Q - s * C); return abs(dx * c + dy * s) < la + lb * k + h[2] * z && abs(dx * s - dy * c) < g[2] + lb * z + h[2] * k && abs(dx * C + dy * Q) < lb + la * k + g[2] * z && abs(dx * Q - dy * C) < h[2] + la * z + g[2] * k;
  };
  // Devant un brancard rangé contre le mur, le couloir se resserre : qui roule de ce côté s'écarte, qui vient en face serre le sien.
  const large = (z, r, rx) => { [z[0], z[1]] = H.couloirs.large(z[0], z[1], { r, rx, pente: .32, voie: 17.2, dx: cos(z[2]), dy: sin(z[2]) }); return z; };
  const surPlan = (C, m, s) => { if (C.wheel) { const z = locate(m.path, s); return large([z[0], z[1], headAlong(m.path, s), 0], 3.4, 4); } return large([...poseA(m.path, s)], 3.5, 10); };
  const rampe = (m) => min(.4, .8 * cadence / max(.01, m.t1 - m.t0));
  /** Où en est-on à la minute T : [le chemin fait, de combien on se serre à droite]. */
  const avancee = (C, m, T) => { const d = m.t1 - m.t0 || 1e-6, P = C.plan; if (!P || P.m !== m) return [m.path.len * allure(clamp((T - m.t0) / d, 0, 1), rampe(m)), 0]; const i = clamp((T - m.t0) / d, 0, 1) * P.n, a = min(P.n - 1, Math.floor(i)), u = i - a; return [m.path.len * allure(P.j[a] + (P.j[a + 1] - P.j[a]) * u, rampe(m)), P.w[a] + (P.w[a + 1] - P.w[a]) * u]; };
  const poseAu = (C, T) => { const m = C.mv; if (!m?.path || C.c.mv !== m) return [C.x, C.y, C.h]; const [s, w] = avancee(C, m, T), z = surPlan(C, m, C.lagm === m ? max(0, s - C.lag) : s); return w ? [z[0] + sin(z[2]) * w, z[1] - cos(z[2]) * w, z[2]] : z; };
  const planifier = (C, m) => {
    const d = m.t1 - m.t0, n = clamp(Math.ceil(d / (cadence * TRANCHE)), 6, 110), len = m.path.len, G0 = GAB(C, true), gd = [G0[0] - .5, G0[1] + .5, G0[2] + .25], deja = C.plan?.m === m || now - m.t0 > .1, i0 = clamp(Math.floor((now - m.t0) / d * n) + (deja ? 2 : 0), 0, n - 1); if (len < 6 || !(d > 0) || i0 > n - 4) return 0;
    const autres = []; for (const D of carts.values()) if (D !== C && D.x != null && (D.c.mv || D.al > .2) && (!D.c.gone || D.rentre)) autres.push(D); if (!autres.length) return 0;
    const Q = []; for (let j = 0; j <= 2 * n; j++) Q.push(surPlan(C, m, len * allure(j / (2 * n), rampe(m))));
    const T = autres.map((D) => { const g = GAB(D, D.c.mv === D.mv && D.mv), l = []; for (let i = 0; i <= n; i++) { const t = m.t0 + d * i / n; l.push(D.c.mv && D.c.mv.to === H.west.amb && !D.veh && t > D.c.mv.t1 ? [1e6, 0, 0] : poseAu(D, t)); } return [g, l, D.c.mv ? 60 : 25]; });
    const serre = (z) => [z[0] + sin(z[2]) * 2.6, z[1] - cos(z[2]) * 2.6, z[2]], large = C.wheel || C.crew ? null : Q.map((z) => { const q = serre(z), c = cos(z[2]), s = sin(z[2]); for (const f of [-9.5, 0, 9.5, 14]) for (const g of [-4.6, 4.6]) { const x = q[0] + c * f - s * g, y = q[1] + s * f + c * g; if (x < 4 || !H.hall(x, y) || !H.hall(x, y - 1.4) || !H.hall(x, y + 1.4)) return null; } return q; });
    const vu = new Float32Array((n + 1) * (2 * n + 1) * 2).fill(-1), gene = (i, j, l) => { const o = ((i * (2 * n + 1)) + j) * 2 + l; if (vu[o] >= 0) return vu[o]; const p = l ? large[j] : Q[j]; let c = 0; for (const [g, L, k] of T) if (touche(p, gd, L[i], g)) c += k; return (vu[o] = c); };
    const P0 = C.plan?.m === m ? C.plan : null, j0 = P0 ? Math.round(P0.j[i0] * 2 * n) : 2 * i0; let nu = 0; for (let i = i0; i <= n; i++) nu += gene(i, P0 ? Math.round(P0.j[i] * 2 * n) : 2 * i, 0); if (!nu) return 0;
    // L'état : le retard en demi-tranches (de -AVANCE à RETARD), et si l'on se serre. Chaque tranche, on s'arrête, on ralentit, on suit ou on presse le pas.
    const K = RETARD + AVANCE + 1, N_ = K * 2; let A = new Float32Array(N_).fill(1e9), B = new Float32Array(N_); const D = new Int16Array((n + 1) * N_); A[(2 * i0 - j0 + AVANCE) * 2] = 0;
    for (let i = i0 + 1; i <= n; i++) { B.fill(1e9); for (let k = 0; k < K; k++) { const j = 2 * i - (k - AVANCE); if (j < 0 || j > 2 * n) continue; for (let l = 0; l < (large?.[j] ? 2 : 1); l++) {
      let b = 1e9, de = -1; for (let v = -1; v <= 2; v++) { const a = k - v; if (a < 0 || a >= K) continue; const cv = v === 0 ? 0 : v === 2 ? .5 : v < 0 ? .22 : .35; for (let e = 0; e < 2; e++) { const c = A[a * 2 + e] + cv + (e !== l ? .5 : 0); if (c < b) { b = c; de = a * 2 + e; } } }
      if (de < 0 || b > 1e8) continue; const r = k - AVANCE; B[k * 2 + l] = b + gene(i, j, l) + .0012 * r * r + (l ? .06 : 0); D[i * N_ + k * 2 + l] = de; } } [A, B] = [B, A]; }
    let e = AVANCE * 2; if (A[e] > 1e8) return nu; const j = new Float32Array(n + 1), w = new Float32Array(n + 1); for (let i = n; i > i0; i--) { j[i] = (2 * i - ((e >> 1) - AVANCE)) / (2 * n); w[i] = e & 1 ? 2.6 : 0; e = D[i * N_ + e]; } for (let i = 0; i <= i0; i++) { j[i] = P0 ? P0.j[i] : i / n; w[i] = P0 ? P0.w[i] : 0; } { const f = P0 ? P0.j[i0] - j0 / (2 * n) : 0; j[i0] = j0 / (2 * n) + f; for (let i = 1; i < 7 && i0 + i < n; i++) j[i0 + i] = max(j[i0 + i - 1], j[i0 + i] + f * (1 - i / 7)); }
    const flou = (l, r) => l.map((v, i) => { if (i <= i0) return v; const q = min(r, i - i0, n - i); let a = 0, b = 0; for (let k = -q; k <= q; k++) { const g = 1 + cos(PI * k / (q + 1)); a += l[i + k] * g; b += g; } return a / b; }); let reste = 0; const J = flou(j, 5), Wd = flou(w, 6); for (let i = i0; i <= n; i++) reste += gene(i, Math.round(J[i] * 2 * n), 0); C.plan = { m, n, j: J, w: Wd }; return Wd.some((v) => v) ? min(reste, 1) : reste;
  };
  /** Un trajet commence : il cède à ceux qui roulent déjà ; s'il ne peut pas, ce sont eux qui cèdent. */
  const ceder = (C, m) => { C.plan = null; if (saut) return; let r = planifier(C, m); if (r > 0) for (const D of carts.values()) if (D !== C && D.c.mv && D.c.mv === D.mv && hyp(D.x - C.x, D.y - C.y) < 260) { const P = D.plan; planifier(D, D.mv); if (D.plan === P) continue; r = planifier(C, m); if (!r) break; } };

  /* ---------- Les brancards ---------- */
  /** Quelqu'un est assis au mur, un brancard attend : celui qui roule s'écarte avant d'arriver à sa hauteur, et revient après. */
  const ecarter = (C, h) => {
    const ux = cos(h), uy = sin(h), K = C.pusher || C.crew ? 16.5 : 10.5, dehors = C.x < 4, G = []; let v = 0; C.pres = false; if (dehors || inHall(C.x, C.y)) {
      const vois = (x, y, r, z = 5) => { const rx = x - C.x, ry = y - C.y; if (abs(rx) > 56 || abs(ry) > 56) return; const f = abs(rx * ux + ry * uy) - K - r, g = rx * uy - ry * ux, d = (3.8 + r) * (1 - ease(max(0, f) / 34)); if (f < 34 && abs(g) < d + 9) G.push([g, d, f < 3, z]); }, long = (D, r, z) => { for (const k of [-6.6, 0, 6.6]) vois(D.x + cos(D.h) * k, D.y + sin(D.h) * k, r, z); };
      for (const a of assis_) vois(a.x, a.y, 2.1); for (const D of foule.ranges) { long(D, 3.5); if (hyp(D.x - C.x, D.y - C.y) < 26) C.pres = true; } for (const D of carts.values()) if (D !== C && !D.wheel && D.x != null && D.al > .3 && (dehors || (!(D.c.mv && D.v0 > .5 || D.lag > .5) && inHall(D.x, D.y)))) { const cede = dehors || !D.c.mv || D.c.id < C.c.id; long(D, cede ? 3.5 : 1, D.c.mv ? 1 : 5); if (hyp(D.x - C.x, D.y - C.y) < 30) C.pres = true; if (D.pusher) vois(D.pusher.x, D.pusher.y, cede ? 1.8 : 0, 1); }
      // De tous les décalages possibles, le plus petit qui dégage tout, sans entrer dans un mur.
      if (G.some(([g, d]) => abs(g) < d)) { let b = 1e9; const p = C.ecart || 0; for (let k = -20; k <= 20; k++) { const w = k * .4; if (dehors && abs(w) > 7.7) continue; let c = .1 * abs(w) + .15 * abs(w - p); for (const [g, d, la, z] of G) c += z * max(0, d - abs(g - w)) + (la && (g - w) * (g - p) < 0 ? 40 : 0); if (c < b && (dehors || !w || inHall(C.x + uy * (w + Math.sign(w) * 3.6), C.y - ux * (w + Math.sign(w) * 3.6)))) { b = c; v = w; } } } }
    { const e = C.ecart || 0, w = clamp((v - e) * 7, -17, 17); C.ve = (C.ve || 0) + clamp(w - (C.ve || 0), -90 * dt, 90 * dt); if (abs(v - e) < .05) C.ve = 0; C.ecart = e + C.ve * dt; } C.x += uy * C.ecart; C.y -= ux * C.ecart;
  };
  /** Le moteur l'a rendu, mais il a dû laisser passer quelqu'un : il finit d'abord sa route. */
  const traine = (C) => C.pro && C.c.gone && C.lag > .5 && C.lagm === C.mv && !C.rider && !saut;
  /* Qui roule depuis plus longtemps a réservé les quelques mètres devant lui. L'autre ralentit, attend avant, puis rattrape. Qui est déjà
     dans le passage le dégage ; qui est arrêté par un autre ne réserve plus rien. Et si les deux
     se bloquent, le dernier parti recule de quelques pas. */
  const devant_ = (C, m, q, w) => { const z = surPlan(C, m, min(m.path.len, q)), e = w + (C.ecart || 0); return [z[0] + C.jx + sin(z[2]) * e, z[1] + C.jy - cos(z[2]) * e + (C.dev || 0), z[2]]; };
  const NU = (C, k) => (C.wheel ? [-3 - k, 3 + k, 2.4 + k] : [-9.6 - k, 9.6 + k, 3 + k]);
  const PAS_ = [1.5, 3.5, 6, 10, 15, 20, 26, 32], reserve = (D) => { if (D.rvT === t && D.rvM === D.mv) return D.rvL; const m = D.mv, l = []; if (D.c.mv === m && m?.path) { const q = D.lagm === m ? D.sv : avancee(D, m, now)[0]; for (const k of PAS_) l.push(devant_(D, m, q + k, D.w_ || 0)); } D.rvT = t; D.rvM = m; return (D.rvL = l); };
  const avant_ = (D, C) => D.mv.t0 < C.mv.t0 || (D.mv.t0 === C.mv.t0 && D.c.id < C.c.id);
  const roule_ = (D) => D.mv && (D.c.mv === D.mv || D.lag > .5);
  const garder = (C, m, [s, w]) => {
    C.w_ = w; if (saut || C.x == null || !dt) { C.lag = C.lagm === m && C.x != null ? C.lag : 0; C.sp = s; return [C.lag ? C.sv : s, w]; }
    if (C.lagm !== m) { C.lagm = m; C.lag = 0; C.sv = s; C.sp = s; C.vg = C.v0 || 0; C.att = C.force = 0; } const q = C.sv, vp = clamp((s - (C.sp ?? s)) / dt, 0, 60); C.sp = s; C.tenu_ = false; C.par_ = null; let recule = false;
    const N_ = []; for (const D of carts.values()) if (D !== C && D.x != null && D.al > .3 && !D.dedans && ((D.mv && (D.c.mv === D.mv || D.lag > .5)) || (D.pro && D.x < 2)) && abs(D.x - C.x) < 62 && abs(D.y - C.y) < 62) N_.push(D);
    const lag = s - q, reste = max(0, m.t1 - now) / cadence; let va = vp + min(16, 2 * lag), libre_ = 99;
    if (N_.length && lag < (C.pro ? 110 : 12 * reste + 14) && !(C.force > t)) {
      // La marge que l'on a déjà : on ne la réduit pas davantage. [où il est, sa taille, dans combien de secondes].
      const ici = [C.x, C.y, C.h], L = []; for (const D of N_) { const o = [D.x, D.y, D.h], roule = roule_(D), apres = roule && avant_(D, C), k = (apres ? [.45, .2, 0] : [.12, 0]).find((k) => !touche(ici, NU(C, k), o, NU(D, k))); if (k != null) L.push([o, NU(D, k), NU(C, k), -1, D]); if (apres) { if (D.tenu_ && D.par_ !== C) continue; const G = NU(D, .3), g = NU(C, .3), R = reserve(D), v = max(9, D.v0 || 0); if (!R.some((z) => touche(ici, g, z, G))) R.forEach((z, i) => L.push([z, G, g, PAS_[i] / v, D])); else if (D.tenu_ && D.par_ === C) recule = true; } }
      if (L.length) { let e0 = 0; for (const e of [1.2, 3, 5.5, 9, 13, 18]) { const p = devant_(C, m, q + e, w); const te = e / max(9, C.vg || 0); const b = L.find(([z, G, g, tz]) => (tz < 0 || abs(tz - te) < 1.3) && touche(p, g, z, G)); if (b) { libre_ = e0; C.par_ = b[4]; break; } e0 = e; } }
    }
    if (recule) { const p = devant_(C, m, max(0, q - 2), w); for (const D of carts.values()) if (D !== C && D.x != null && D.al > .3 && abs(D.x - C.x) < 40 && abs(D.y - C.y) < 40 && touche(p, NU(C, 0), [D.x, D.y, D.h], NU(D, 0)) && !touche([C.x, C.y, C.h], NU(C, 0), [D.x, D.y, D.h], NU(D, 0))) recule = false; }
    if (libre_ > 18 && lag < .02 && vp < 48 && !recule) { C.vg = vp; C.lag = 0; return [(C.sv = s), w]; }
    va = min(va, 48); va = recule ? -9 : min(va, libre_ > 18 ? 99 : Math.sqrt(130 * libre_)); const v0 = C.vg || 0; C.vg = v0 + clamp(va - v0, -130 * dt, 70 * dt); C.tenu_ = libre_ < 1 && C.vg < 2; if (C.tenu_) { if ((C.att = (C.att || 0) + dt) > 6) { C.att = 0; C.force = t + 3; } /* jamais d'attente sans fin */ } else if (C.vg > 8) C.att = 0; C.sv = clamp(q + C.vg * dt, 0, s); C.lag = s - C.sv; return [C.sv, w];
  };
  /** Dehors, on ne s'engage pas là où passe un autre : on s'arrête un instant, puis l'on rattrape. Celui qui roule depuis plus longtemps passe d'abord. */
  const retenir = (C, m, [s, w]) => {
    // Dehors, on revoit son horaire quand quelqu'un a pris du retard : mieux vaut ralentir de loin que s'arrêter nez à nez.
    if (C.pro && C.x != null && C.x < 45 && !saut && C.lag < 1 && t > (C.revu || 0)) { let e = 0; for (const D of carts.values()) if (D !== C && D.pro && D.mv && D.x < 80) e = max(e, abs((D.lag || 0) - (D.vu_ || 0))); if (e > 4) { C.revu = t + .7; for (const D of carts.values()) D.vu_ = D.lag || 0; planifier(C, m); [s, w] = avancee(C, m, now); if (C.lagm === m) s = max(s, C.sv); } }
    if (C.wheel || !C.pro || C.x == null || C.x > 14) return garder(C, m, [s, w]); C.w_ = w; C.tenu_ = false; C.vg = C.v0 || 0; if (saut) { C.lag = C.lagm === m ? C.lag : 0; if (!C.lag) return [s, w]; }
    if (C.lagm !== m) { C.lagm = m; C.lag = 0; C.sv = s; C.tot = 0; }
    let qui = null; const entre = m.from === H.west.amb && C.tot < 9; /* à la porte, qui sort passe avant qui entre */ const but = max(C.sv, C.sv + min(s - C.sv, min(56 * dt * cadence / SEC, (s - (C.sp ?? s)) + 30 * dt * cadence / SEC))); C.sp = s; let r = C.sv;
    const gene = (q) => { const z = surPlan(C, m, q), e = C.ecart || 0, p = [z[0] + C.jx + sin(z[2]) * (w + e), z[1] + C.jy - cos(z[2]) * (w + e), z[2]]; let n = 0; if (p[0] < 40) for (const D of carts.values()) { if (D === C || D.wheel || D.x == null || D.x > 60 || D.al < .02 || D.dedans) continue; if (entre && p[0] > -13 && p[0] < -6 && D.x > 0 && D.x < 60 && D.c.mv?.to === H.west.amb) { qui = D; n += 9; } const passe = D.cede === C && D.mv && (D.c.mv === D.mv || D.lag > .5) && (D.mv.t0 > m.t0 || (D.mv.t0 === m.t0 && D.c.id > C.c.id)); if (passe && C.att > 1.2) continue; const R = passe ? [-9.4, 9.4, 2.85] : [-9.9, 9.9, 3]; if (touche(p, R, [D.x, D.y, D.h], R)) qui = D, n += max(.1, 24 - hyp(p[0] - D.x, p[1] - D.y)); } return n; };
    const g0 = gene(C.sv), g1 = gene(but), g2 = gene(min(m.path.len, but + 3)); if (C.tot > 9 || (g0 && C.att > .5) || !g1 && !g2 || g1 < g0 || (g0 && g1 <= g0)) r = but; C.cede = r === C.sv && but > r ? qui : null; C.att = C.cede ? (C.att || 0) + dt * cadence / SEC : 0; if (C.cede) C.tot += dt * cadence / SEC;      /* neuf secondes d'arrêt par trajet, pas plus : jamais d'embouteillage sans fin */ C.sv = r; C.lag = s - r; return [r, w];
  };
  // Trop d'ambulances à la fois : le moteur donne la même dernière place à tous ceux qui débordent. Ils se rangent en deux files sur le parvis, équipe repartie.
  const FILE_ = [[-15, 0], [-30, 1], [0, 12], [-15, 12], [-30, 13]], deborde = (c, C, l) => { if (!l.dehors || C.pousse?.[0] === l) return; let pris = false; const u = new Set(); for (const D of carts.values()) if (D !== C && D.pro && !D.c.gone && (D.c.at === l || D.c.mv?.to === l)) { if (D.pousse?.[0] === l) u.add(D.pousse[3]); else if (D.c.id < c.id) pris = true; } if (pris) { let i = 0; while (u.has(i) && i < 4) i++; C.pousse = [l, ...FILE_[i], i]; } };
  const rolling = (c, C) => {
    C.rider = c.rider && folk.get(c.rider.id); C.v = 0; C.rev = false; const k = Math.exp(-5 * dt);
    const suite_ = !c.mv && C.lag > .5 && C.lagm === C.mv && C.mv?.to === c.at ? C.mv : null;      // retenu en chemin : il finit son trajet
    if (c.mv || suite_) {
      const m = c.mv || suite_, px = C.x, py = C.y, ph = C.h;
      if (!m.path && c.helico) m.path = helico.chemin(C, m); if (!m.path) { const sort = c.pro && m.from === H.west.amb && (C.bay || C.rue); m.path = c.wheel ? buildPath(H, m, 3.6, 7) : manoeuvre(H, c.pro && m.to === H.west.amb ? { ...m, to: { ...m.to, in: C.veh ? [[-14, 57], [C.bay[0], 58.5], [C.bay[0], C.bay[1] + RETOUR]] : [trottoir(C)] } } : m, 4.2, sort ? (C.bay ? [[C.bay[0], C.bay[1] + DEHORS], [C.bay[0], 61]] : [C.rue]) : null); C.sort = c.pro && m.to === H.west.amb; /* on ressort tout droit, sur le trottoir, sans barrer l'entrée */ if (sort && (C.x == null || C.al < .1)) { [C.x, C.y] = m.path.p[0]; C.h = m.path.h[0]; } }
      if (C.mv !== m) { C.mv = m; const q = m.path.p[0], d = C.x == null ? 99 : hyp(q[0] - C.x, q[1] - C.y); C.jx = d < 40 ? C.x - q[0] : 0; C.jy = d < 40 ? C.y - q[1] : 0; if (C.x == null) { C.x = q[0]; C.y = q[1]; } C.pousse = null; ceder(C, m); }
      const [s, w] = retenir(C, m, avancee(C, m, now)); if (!C.pousse && !c.wheel && s < .7 * m.path.len && m.to !== H.west.amb && (m.to.h === S_ || m.to.v)) for (const D of carts.values()) if (D !== C && !D.wheel && D.c.at === m.to && !D.pousse && !D.c.gone && (!D.c.mv || D.c.mv.t1 < m.t1)) C.pousse = m.to.v ? [m.to, 0, 8.6] : [m.to, 8.6, 0]; /* la place est déjà prise : on se range à côté */ if (c.pro && !(m.to === H.west.amb && (C.rue || C.veh))) deborde(c, C, m.to); const z = surPlan(C, m, s), h = z[2]; C.jx *= k; C.jy *= k; C.x = z[0] + C.jx + sin(h) * w; C.y = z[1] + C.jy - cos(h) * w; { let v = 0; if (!c.wheel && abs(cos(h)) > .9) for (const q of S.spills) if (abs(q.x - C.x) < 26 && abs(q.y - C.y) < 10) v = min(v, q.y - q.r - 4.6 - C.y); C.dev = (C.dev || 0) + (v - (C.dev || 0)) * min(1, 2.6 * dt); C.y += C.dev; } if (C.pousse?.[0] === m.to) { const e = ease((s / m.path.len - .72) / .18); C.x += C.pousse[1] * e; C.y += C.pousse[2] * e; } if (px == null) C.h = h; if (c.wheel || px == null) C.h = wrap(C.h + clamp(wrap(h - C.h) * min(1, 9 * dt), -3.5 * dt, 3.5 * dt)); else { C.biais = (C.biais || 0) + (clamp(Math.atan2(C.ve || 0, max(8, C.v0 || 0)) * (z[3] ? -1 : 1), -.36, .36) * (C.pres ? .15 : c.helico && C.y < helico.port.gy + 20 ? 0 : .9) - (C.biais || 0)) * min(1, 6 * dt);      /* pour s'écarter, il se met en biais et y roule, au lieu de glisser de côté ; le long d'un autre brancard, il reste droit */
        const w = clamp(wrap(h + C.biais - C.h) * 14, -3.2, 3.2), k = 26 * dt; C.w = (C.w || 0) + clamp(w - (C.w || 0), -k, k); C.h = wrap(C.h + (dt > .06 ? wrap(h + C.biais - C.h) * min(1, 9 * dt) : C.w * dt)); }      /* lourd : il ne se met pas à tourner d'un coup */
      if (!c.wheel) ecarter(C, h);
      const v = px == null || !dt ? 0 : hyp(C.x - px, C.y - py) / dt; C.rev = !c.wheel && !!z[3]; C.v = v + (px == null || !dt || c.wheel ? 0 : abs(wrap(C.h - ph)) * 9 / dt); C.wd += v * dt * (c.wheel || C.rev ? 1 : -1); C.v0 = v; C.vm = (C.vm ?? v) + (v - (C.vm ?? v)) * min(1, 3 * dt); C.elan = (C.elan || 0) + (clamp((v - C.vm) * .1 * (C.rev ? -1 : 1), -.45, 1.1) - (C.elan || 0)) * min(1, 8 * dt);
    } else { let [x, y] = endOf(c.at); let h = c.at === H.west.amb ? O : c.at.h; if (c.at === H.west.amb && C.rue && !(C.bay && !C.sort)) { [x, y] = C.rue; if (C.sort) h = E; } if (c.at === H.west.amb && C.bay && (!C.sort || C.veh)) { x = C.bay[0]; y = C.bay[1] + (C.sort ? RETOUR : DEHORS); h = S_; if (C.x != null && hyp(C.x - x, C.y - y) > 3) { C.x = null; C.al = 0; } } if (c.helico && c.at === H.west.amb) [x, y, h] = helico.repos(); const rang = c.at === H.west.amb && (C.rue || C.veh), q = rang ? null : quais.get(c.at); if (c.pro && !rang) deborde(c, C, c.at); if (rang) C.pousse = null; if (C.pousse?.[0] === c.at) { x += C.pousse[1]; y += C.pousse[2]; } else C.pousse = null; if (q) { x += q[0]; y += q[1]; h = q[2]; } const px = C.x, py = C.y; if (C.x == null || hyp(C.x - x, C.y - y) > 60) { C.x = x; C.y = y; C.h = h; } C.x += (x - C.x) * (1 - k); C.y += (y - C.y) * (1 - k); C.h = wrap(C.h + wrap(h - C.h) * (1 - k)); if (px != null && dt) C.v = min(6, hyp(C.x - px, C.y - py) / dt); }
  };

  /* ---------- Les secours, la rue ---------- */
  // Le trajet des ambulances, les voitures et les passants sont dans ville.js.
  const rescue = (ev) => { const b = VILLE.quais.find((q) => !vehs.some((v) => v.bay === q && !v.left)); if (!b) { dehors.arrive.delete(ev); return; } const g = ev.i.grav; vehs.push({ model: g === 4 ? "smur" : ev.burst || ev.i.seed % 2 < 1 ? "vsav" : "ambulance", bay: b, t0: ev.t, ev, siren: g > 2 || ev.burst, h: N, wd: 0, open: 0, C: null, scene: true, fini: false, po: 0, pe: 0, cab: 0, rail: 0, a0: max(dehors.arrive.get(ev) ?? 0, ev.t - 2.95) /* garée en avance : on attend dedans, portes fermées */ }); };
  const crewOf = (C, c) => {
    const role = { vsav: "sp", smur: "smur" }[c.crew] || "amb", ux = cos(C.h), uy = sin(C.h), go = (C.go = C.v > .5 ? .35 : max(0, (C.go || 0) - dt)) > 0, busy = c.rider && !c.mv; C.crew ||= Array.from({ length: role === "smur" ? 3 : 2 }, (_, i) => actor("c" + c.id + i, lookOf(c.id * 7.3 + i * 31, { role, f: h1(c.id + i) < .5, age: 34, vie: true }), h1(c.id + i * .37), { own: true, nom: "", role }));
    // Le premier pousse, aux pieds. Les autres le suivent, dans ses pas : là où il est passé, ils passent. À l'arrêt, et tant qu'on tire le brancard
    // de sa place, ils se tiennent de part et d'autre de lui.
    const m = C.x > 0 ? H.modAt(C.x, C.y) : null, X1 = C.x + ux * 6 + uy * 6.5, Y1 = C.y + uy * 6 - ux * 6.5, sas = m?.id === "sas" && !S.staff.some((s) => { const b = s.cur?.p && !s.mv && folk.get("s" + s.id); return b && b.tx != null && hyp(b.tx - X1, b.ty - Y1) < 9; });      // un soignant travaille entre deux brancards : on lui laisse la place
    // À quai contre un lit : le deuxième se met au pied du lit ; à deux, chacun un coin du drap.
    const qui = C.rider || C.last, L_ = !go && !c.mv && qui?.p?.place?.side === c.at ? qui.p.place.bed : null, l_ = L_ ? (L_[1] - C.y) * ux - (L_[0] - C.x) * uy : 0, lit_ = abs(l_) > 4.5 && abs(l_) < 13 ? l_ : 0;
    C.crew.forEach((a, i) => {
      let f = [BRAS - (C.elan || 0), 13.6, 13.6][i], sd = [0, -6.4, 6.4][i]; if (i === 1 && sas && !go) f = 6; if (i === 1 && lit_) { f = BRAS + .4; sd = lit_; } if (i) { const P = (a.rang ??= [f, sd]), dx = f - P[0], dy = sd - P[1], l = hyp(dx, dy), u = l ? min(1, 6 * dt, 14 * dt / l) : 0; P[0] += dx * u; P[1] += dy * u; [f, sd] = P; }
      let px = C.x + ux * f - uy * sd, py = C.y + uy * f + ux * sd, cap = i && (C.rev || !go) ? C.h : C.h + PI; if (!i) { const T = (C.trace ??= []), q = T.at(-1); if (!q || hyp(q[0] - px, q[1] - py) > 1.2) { if (q && (hyp(q[0] - px, q[1] - py) > 25 || C.rev)) T.length = 0; T.push([px, py]); if (T.length > 40) T.shift(); } }
      else if (go && !C.rev && C.trace?.length > 1) { let d = 6.6 * i, x = C.crew[0].tx, y = C.crew[0].ty; for (let k = C.trace.length - 1; k >= 0 && d > 0; k--) { const [u, v] = C.trace[k], l = hyp(u - x, v - y); if (l < .01) continue; const e = min(1, d / l); cap = Math.atan2(y - v, x - u); x += (u - x) * e; y += (v - y) * e; d -= l; } if (d <= 0) { px = x; py = y; a.rang = [13.6, sd]; } else cap = C.h + PI; }
      // Il rejoint sa place au pas : le brancard démarre, tourne ou s'arrête, lui n'est jamais déplacé d'un bond.
      if (i && a.tx != null && !saut && !a.libre) { const x = px - a.tx, y = py - a.ty, l = hyp(x, y), q = max(20, 1.6 * (C.v0 || 0) + 6) * dt * max(1, cadence / SEC); if (l > q && l < 60) { px = a.tx + x / l * q; py = a.ty + y / l * q; if (l > 4) cap = Math.atan2(y, x); } }
      a.but = [px, py]; if (a.libre) return; a.add = []; place(a, px, py, cap, 160); a.turn = i ? 7 : 14; a.grip = null; a.ox = a.oy = 0; a.tenait = a.prise; a.prise = false; a.fixed = i === 0; a.back = i === 0 && C.rev; if (!i) { C.pusher = a; if (go || !busy) a.grip = barre(C, false); } a.pose = i === 0 ? (go ? "push" : busy ? pick(a, 1, 9, ["pushIdle", "pushIdle", "cross"]) : "pushIdle") : go ? "walk" : busy ? pick(a, 1, 7, ["talk", "write", "cross", "listen"]) : "idle"; if (a.pose === "write") a.add = ["clipboard"]; if (!go && i) faceTo(a, C.x - ux * 5, C.y - uy * 5); if (C.rider) C.last = C.rider; if (i < 2 && !go && C.last?.gl != null && C.last.pas && (!i || lit_)) { a.grip = null; tirer(a, C.last, 1); } a.doing = { sp: "pompier", smur: "équipe du SMUR", amb: "ambulancier" }[role] + (busy ? ", attend une place" : "");
    });
  };

  /* ---------- Descendre de l'ambulance, y remonter ----------
     Le moteur dit à quelle minute le brancard part vers l'entrée, à laquelle il est revenu ; tout ce qui se passe à quai se joue avant ou après. Un quai
     regarde le nord : (0, 0) est le milieu du véhicule, y va vers l'arrière, x vers l'est. Les temps sont en secondes à vitesse normale, comptées sur l'horloge
     de la garde : on accélère, on saute, et chacun est où il doit être.
     Le portier ouvre et referme : l'ambulancier du volant ; au SMUR, le troisième ; chez les pompiers, le conducteur, qui reste au véhicule.
     Le premier (crew[0]) tire le brancard, côté pieds ; le deuxième a voyagé dans la cellule, près du patient. */
  const SEC = .36, ARR = 29.5, DEDANS = 18.3, DEHORS = 41.5, RETOUR = 50, HAUT = 3.5, PLANCHER = 5.6, PORTE_O = 1.6, PORTE_E = 2.35, GOND = [9.2, 29.75], [T_OUV, T_TIRE, T_PIEDS, T_BAS, T_FIN] = [3, 4.8, 6.6, 7.05, 7.6];
  const suite = (K, s) => { let i = 1; while (i < K.length - 1 && K[i][0] < s) i++; const a = K[i - 1], b = K[i], u = clamp((s - a[0]) / (b[0] - a[0] || 1e-6), 0, 1); return [a[1] + (b[1] - a[1]) * u, a[2] + (b[2] - a[2]) * u]; };
  const lisse = (K, s) => { let x = 0, y = 0; for (let k = -3; k <= 3; k++) { const q = suite(K, s + k * .06), g = 4 - abs(k); x += q[0] * g / 16; y += q[1] * g / 16; } return [x, y]; };
  /** Une étape après l'autre : [x, y] ou [x, y, pause], à l'allure va (unités par seconde). */
  const trace = (s0, va, ...P) => { const K = [[s0, P[0][0], P[0][1]]]; for (let i = 1; i < P.length; i++) { const p = K.at(-1), q = P[i]; K.push([p[0] + hyp(q[0] - p[1], q[1] - p[2]) / va, q[0], q[1]]); if (q[2]) K.push([K.at(-1)[0] + q[2], q[0], q[1]]); } return K; };
  const tenue = (a, v, x, y, h, pose) => { place(a, v.bay[0] + x, v.bay[1] + y, h, 700); a.fixed = true; a.turn = 8; a.pose = pose; a.add = []; a.held = a.grip = null; a.ox = a.oy = 0; a.tenait = a.prise; a.prise = false; a.back = false; };
  /** Suit sa trace : il regarde où il va ; arrivé, il se tourne vers h. */
  const suit = (a, v, K, s, h, pose = "idle") => { const p = lisse(K, s), q = lisse(K, s + .08), m = hyp(q[0] - p[0], q[1] - p[1]) > .35; tenue(a, v, p[0], p[1], m ? Math.atan2(q[1] - p[1], q[0] - p[0]) : h, m ? "walk" : pose); return p; };
  const bout = (e, th) => [e * (GOND[0] - 9 * cos(th)), GOND[1] + 9 * sin(th)], poigne = (a, v, p, q, z = 9.4) => prendre(a, [v.bay[0] + p[0], v.bay[1] + p[1], z], [v.bay[0] + q[0], v.bay[1] + q[1], z]);
  /** Les deux battants, tirés à deux mains, puis lâchés : ils finissent leur course seuls. s : les secondes depuis la main sur la poignée. */
  const ouvrir = (v, a, s) => { const th = .9 * ease(s / .95), f = ease((s - .8) / .75), g = (m) => max(th, .87 + (m - .87) * f) * (s > .8 ? 1 : 0) || th; v.po = g(PORTE_O); v.pe = g(PORTE_E); if (a && s < 1) { tenue(a, v, 0, GOND[1] + 9 * sin(th) + 3.9, N, s > 0 ? "walk" : "listen"); a.back = true; const e = bout(1, th), o = bout(-1, th); poigne(a, v, [o[0] + .3, o[1] + .5], [e[0] - .3, e[1] + .5]); } };
  // Refermer : le battant est d'abord, tiré par son bord, puis lancé ; l'autre ensuite.
  const FERME = 2.35, fermer = (v, a, s, x0, y0) => {
    const K = [[-1, x0, y0], [0, 11.4, 41], [.5, 2.4, 41], [.62, 2.4, 41], [1.05, -6.9, 41.4], [1.1, -6.9, 41.4], [1.4, -2.4, 41], [1.6, -2.4, 41], [2.1, 0, 35.4], [3, 0, 35.4]], p = lisse(K, s), tient = (px) => Math.acos(clamp((GOND[0] - abs(px) - 2.3) / 9, -1, 1));
    v.pe = s < 0 ? PORTE_E : s < .56 ? min(PORTE_E, tient(p[0])) : 1.0 * (1 - ease((s - .56) / .4)); v.po = s < 1.05 ? PORTE_O : s < 1.42 ? min(PORTE_O, tient(p[0])) : 1.0 * (1 - ease((s - 1.42) / .4)); if (!a) return;
    suit(a, v, K, s, N, "listen"); const e = s > 0 && s < .56 ? 1 : s > 1.05 && s < 1.42 ? -1 : 0; if (e) { const b = bout(e, e > 0 ? v.pe : v.po); a.th = Math.atan2(b[1] - p[1], b[0] - p[0]); poigne(a, v, [b[0], b[1], 0], [b[0] + e * .3, b[1] + .3, 0]); } else if (s > 2) poigne(a, v, [-1.2, ARR + .9], [1.2, ARR + .9]);
  };
  /** Le brancard sur son rail : y, la hauteur du cadre, le ciseau replié (1) ou non (0). Le chariot de la cellule le suit, puis le lâche. */
  const surRail = (v, C, y, dz, pli) => { C.px_ = C.x; C.x = v.bay[0]; const w = C.y == null ? 0 : (v.bay[1] + y - C.y); C.y = v.bay[1] + y; C.h = S_; C.dz = dz; C.pli = pli; C.v = 0; C.wd += pli < .5 ? w : 0; v.rail = min(5, y - DEDANS) * min(1, dz / HAUT * 1.6); };
  /** Celui qui tire (ou pousse) : les mains à la hauteur du cadre levé, qui est aussi celle de la barre une fois baissé. */
  const aux_pieds = (a, v, y, m) => { const f = max(33.8, y + BRAS); tenue(a, v, 0, f, N, m ? "push" : "pushIdle"); a.back = m > 0; const b = v.bay[1] + max(y + 10.2, 0); a.grip = [[v.bay[0] - 1.5, b, 8.5], [v.bay[0] + 1.5, b, 8.5]]; };
  const cabine = (v) => (v.model === "ambulance" ? -10.8 : v.model === "vsav" ? -14.9 : -14.7), flanc = (v) => ({ ambulance: 10.35, vsav: 10.8, smur: 10.1 })[v.model];
  const MARCHE_ = (y) => (y < ARR ? PLANCHER : y < ARR + 2.2 ? 4.6 : y < ARR + 4 ? 4.6 * (1 - ease((y - ARR - 2.2) / 1.8)) : 0);
  /** Dans la cellule, sur le marchepied, au sol : la hauteur des pieds de chacun. */
  const etager = (v, a) => { const x = a.x - v.bay[0], y = a.y - v.bay[1], k = abs(x) < 9 && y > 5 && y < 34 && v.open > .3 ? MARCHE_(y) : a.siege ? a.siege : 0; a.haut = a.haut == null || saut ? k : a.haut + clamp(k - a.haut, -30 * dt * cadence / SEC, 30 * dt * cadence / SEC); a.siege = 0; };
  /** Plus de quai pour son ambulance : le brancard vient du trottoir et y retourne, à l'écart des portes arrière, chacun à sa place. */
  const trottoir = (C) => { C.rue = null; const l = [...carts.values()].filter((D) => D !== C && D.x != null), r0 = H.west.rang[0], bouche = l.some((D) => D.c.at === r0 || D.c.mv?.to === r0), T = bouche ? TROTTOIR.slice(2) : TROTTOIR; /* la file d'attente barre le passage entre la haie et l'arbre */ return (C.rue = T.find((q) => !l.some((D) => (D.rue && D.rue === q) || hyp(D.x - q[0], D.y - q[1]) < 20 || (D.c.mv?.to === H.west.amb && D.c.mv.path?.p.some((z) => hyp(z[0] - q[0], z[1] - q[1]) < 10)))) || T.map((q) => [min(99, ...l.map((D) => hyp(D.x - q[0], D.y - q[1]))), q]).sort((a, b) => b[0] - a[0])[0][1]); /* tout est pris : la moins serrée */ };
  const equipage = (v, c) => { const role = { vsav: "sp", smur: "smur" }[v.model] || "amb", id = c.id0; return Array.from({ length: role === "smur" ? 3 : 2 }, (_, i) => actor("c" + id + i, lookOf(id * 7.3 + i * 31, { role, f: h1(id + i) < .5, age: 34, vie: true }), h1(id + i * .37), { own: true, nom: "", role, al: 1, doing: { sp: "pompier", smur: "équipe du SMUR", amb: "ambulancier" }[role] })); };
  let nav = 0; const TROTTOIR = [[-51, 86], [-73, 86], [-36, 68], [-62, 68], [-82, 57]];
  /** À quai, avant que le moteur ne connaisse le brancard : on prépare le sien, son équipe et son patient, que l'on rendra au moteur tels quels. */
  const debarquer = (v) => {
    const s = (now - v.a0) / SEC; if (s < 0 || v.pris || v.fini) return; let C = v.av; if (!v.C && now > v.t0 + 1.5) { v.fini = true; v.po = v.pe = v.cab = v.open = 0; v.pt = v.cond = null; v.gyro = false; if (C) carts.delete(C.c.id); return; }      // le moteur n'en a plus besoin : elle repartira
    if (!C) { const id0 = 900 + (Math.abs(Math.round((v.ev.i.seed || 0) * 13 + v.ev.t * 7)) % 5000), c = { id: "av" + ++nav, id0, pro: true, at: H.west.amb, crew: v.model, rider: null, mv: null }; C = v.av = chariot({ h: S_, al: 1, L: 7, R: 3.4, pro: true, wd: 0, jx: 0, jy: 0, c, av: v, bay: v.bay, eq: 1 }); C.crew = equipage(v, c); carts.set(c.id, C);
      if (v.model === "vsav") v.cond = actor("cond" + nav, lookOf(id0 * 3.7 + 11, { role: "sp", f: h1(id0) < .4, age: 38, vie: true }), h1(id0 * .7), { own: true, nom: "", role: "sp", al: 1, doing: "conducteur du VSAV" });
      if (!v.ev.transfert) { const i = v.ev.i, p = (v.faux = { info: i, grav: i.grav, fl: {}, known: true, amb: true, on_: true, st: "amb", at: H.west.amb, cart: c, lie: true, moving: true, act: 0, open: 0, wait: 0, doing: "arrive en ambulance" }); c.rider = p; v.pt = actor("av" + c.id, lookOf(i.seed, { age: i.age, f: i.f, vie: true, nuit: soir(), decor, motif: i.motif }), h1(i.seed), { f: i.f, nom: "", al: 1, own: true }); } }
    const portier = v.model === "ambulance" ? C.crew[0] : v.cond || C.crew[2], K = C.crew, F = flanc(v), y0 = cabine(v), tire = ease((s - T_TIRE) / (T_PIEDS - T_TIRE)), y = DEDANS + (DEHORS - DEDANS) * tire, pli = 1 - ease((s - T_PIEDS) / (T_BAS - T_PIEDS)), dz = HAUT * (1 - ease((s - T_BAS) / (T_FIN - T_BAS))), glisse = tire > 0 && tire < 1;
    v.gyro = true; C.pusher = K[0]; C.rider = v.pt || null; surRail(v, C, y, dz, pli); C.dedans = tire < .5;
    // La porte du passager : au SMUR et chez les pompiers, il en descend ; dans une ambulance, l'accompagnant.
    const accomp = !!v.ev.i.adulte && !v.ev.transfert, pass = v.model !== "ambulance" ? K[0] : null; v.cab = pass || accomp ? ease((s - .2) / .45) * (1 - ease((s - 1.35) / .4)) : 0;
    const descend = (a, s, d) => { const D = trace(d, 23, [F - 3.4, y0], [F + 2.6, y0 + .3, .12], [F + 3.2, y0 + 7], [F + 3.2, 40]); if (s < d + .25) { a.siege = 3.4 * (1 - ease((s - d) / .25)); } a.hide = s < d - .1; return D; };
    v.po = v.pe = 0; if (s >= T_OUV) ouvrir(v, portier, s - T_OUV);
    if (s < T_OUV) { const D = trace(.3, 26, [-F - 2.3, y0], [-F - 2.3, 34.5], [0, GOND[1] + 3.9]); suit(portier, v, D, s, N, "listen"); if (s > T_OUV - .25) poigne(portier, v, [-.4, ARR + .9], [.4, ARR + .9]); }
    else if (s >= T_OUV + 1) { if (portier === K[0]) { if (s < T_TIRE) suit(portier, v, [[T_OUV + .9, 0, 40.4], [T_OUV + 1.05, 0, 40.4], [T_TIRE - .2, 0, 33.8], [T_TIRE, 0, 33.8]], s, N, "pushIdle"); } else { suit(portier, v, [[T_OUV + .9, 0, 40.4], [T_OUV + 1, 0, 40.4], [T_OUV + 1.6, -10.5, 46.5], [99, -10.5, 46.5]], s, -.5, v.guide ??= h1(v.ev.i.seed * 1.7) < .5 ? "salute" : "listen"); if (s > T_OUV + 1.9) faceTo(portier, C.x, C.y); } }
    if (pass) { if (s < T_TIRE) { const D = descend(pass, s, .45), t1 = D.at(-1)[0]; suit(pass, v, [...D, [t1 + .3, 8.5, 47], [T_OUV + 1.15, 8.5, 47], [T_TIRE - .25, 0, 33.8], [T_TIRE, 0, 33.8]], s, N, "listen"); } }
    if (s >= T_TIRE - .15) aux_pieds(K[0], v, y, glisse);
    // Dans la cellule : elle détache le brancard, le suit par la tête, et reste au bord jusqu'à ce qu'il parte.
    { const a = K[1], f = ease((y - 27.5) / 4), Y = max(17, y - 13.4); a.hide = v.po < .02; tenue(a, v, 5.4 + (1.6 - 5.4) * f, Y, f > .5 || glisse ? S_ : O, glisse && y > 30 ? "walk" : f > .5 ? "pushIdle" : "care"); if (f > .5 && s < T_FIN) a.grip = [[C.x + 1.4, C.y - 10.2, 8.2 + dz], [C.x - 1.4, C.y - 10.2, 8.2 + dz]]; }
    if (v.pt) { const a = v.pt; patient(v.faux, a); if (v.po < .02) a.hide = true; else { a.hide = false; } if (accomp) { const b = (a.par ??= adulte(v.ev.i)); b.key = "par" + a.key; b.al = 1; const d = pass ? 1.5 : .45, D = descend(b, s, d), t1 = D.at(-1)[0]; suit(b, v, [...D, [t1 + .7, 10.5, 55], [99, 10.5, 55]], s, -2.2, "listen"); b.al1 = 1; } }
    C.fait = s >= T_FIN;
  };
  /** Le moteur prend la main : le brancard, l'équipe et le patient que l'on a vus descendre sont les siens. */
  const confier = (v, c) => { const C = v.av; carts.delete(C.c.id); C.c = c; C.av = null; C.dz = C.pli = v.rail = 0; C.veh = v; C.dedans = false; surRail(v, C, DEHORS, 0, 0); v.pris = true; v.scene = true; carts.set(c.id, C); for (const a of C.crew) a.hide = false; v.po = PORTE_O; v.pe = PORTE_E; if (v.pt && c.rider) { const a = v.pt; a.p = c.rider; a.nom = c.rider.nom; a.key = c.rider.id; a.own = false; a.sup = "L" + c.id; folk.set(c.rider.id, a); } v.pt = v.faux = null; v.portier = v.model === "ambulance" ? C.crew[1] : v.cond || C.crew[2]; v.attend = v.cond || C.crew[2] || null; return C; };
  /** Il rejoint sa place autour du brancard : en trottinant, par la porte et non à travers le mur. */
  const rejoindre = (a) => { let [X, Y] = a.but; if (X > -5 && a.tx < -9.5) { X = -8; Y = 59; } const dx = X - a.tx, dy = Y - a.ty, l = hyp(dx, dy), m = 33 * dt * cadence / SEC; a.pose = "walk"; a.add = []; a.held = a.grip = null; a.ox = a.oy = 0; a.tenait = a.prise; a.prise = false; a.fixed = true; a.turn = 10; if (l <= m + .4 && X === a.but[0]) { a.libre = 0; return; } place(a, a.tx + dx / l * min(m, l), a.ty + dy / l * min(m, l), Math.atan2(dy, dx), 700); };
  /** Le reste de la scène : on referme derrière le brancard, on rouvre à son retour, on le recharge, chacun remonte, et l'on s'en va. */
  const aQuai = (v) => {
    const C = v.av, c = C?.c; if (!v.pris) return; const P = v.portier, K = C.crew, [bx, by] = v.bay, S0 = (t0) => (now - t0) / SEC, F = flanc(v), y0 = cabine(v), attente = () => { if (!v.cond) return; tenue(v.cond, v, 5.5, 37, S_, pick(v.cond, 1, 8, ["cross", "write", "idle", "phoneCall", "montre"])); v.cond.add = { write: ["clipboard"], phoneCall: ["phone"] }[v.cond.pose] || []; };
    if (saut && (c.gone || !carts.has(c.id))) { if (!v.fini) { v.fini = true; v.po = v.pe = 0; v.cond = null; carts.delete(c.id); if (v.emb) { v.emb.embarque = null; v.emb.al = 0; } } return; }
    if (v.fini) return;
    if (!c.gone || traine(C)) {
      const loin = C.y - by > DEHORS + 8.5 || abs(C.x - bx) > 9, retour = c.mv?.to === H.west.amb;
      // Il attend sur le côté que le brancard soit passé, puis ferme.
      if (!v.tf) { if (saut && loin) { v.tf = now - 9; } else if (loin) { v.tf = now; v.de = [P.tx - bx, P.ty - by]; v.tf += hyp(11.4 - v.de[0], 41 - v.de[1]) / 24 * SEC; v.t0f = now; } else if (v.attend) { tenue(v.attend, v, -10.5, 46.5, -.5, v.guide || "listen"); faceTo(v.attend, C.x, C.y); v.attend.libre = 1; } }
      if (v.tf && !v.to) { const s = S0(v.tf), ap = (v.tf - (v.t0f ?? v.tf)) / SEC || .1; if (s < (v.cond ? FERME : 1.65)) { P.libre = 1; fermer(v, P, s < 0 ? max(-1, s / ap) : s, ...(v.de || [0, 44])); if (s < 0) { const u = clamp(1 + s / ap, 0, 1), d = v.de; tenue(P, v, d[0] + (11.4 - d[0]) * u, d[1] + (41 - d[1]) * u, Math.atan2(41 - d[1], 11.4 - d[0]), "walk"); } } else { fermer(v, null, s); if (v.cond) { const g = S0(v.tf) - FERME; suit(v.cond, v, [[0, 0, 35.4], [.35, 5.5, 37], [99, 5.5, 37]], g, S_, "idle"); if (g > .6) attente(); } else if (P.libre) rejoindre(P); } }
      // Le retour : celui qui marche devant prend de l'avance et ouvre.
      if (retour && !v.to && C.x < 3 && v.tf && S0(v.tf) > FERME + .3) { v.po = v.pe = 0; const a = v.cond || K[1]; v.ouvre = a; v.de = [a.tx - bx, a.ty - by]; v.to = now + hyp(v.de[0], v.de[1] - 33.7) / 27 * SEC; v.t0o = now; }
      if (v.to) rouvrir(v);
      if (saut && retour && C.x < 3 && !v.to) { v.to = now - 9; v.ouvre = v.cond || K[1]; v.de = [0, 34]; }
      return;
    }
    // Revenu au véhicule : le moteur en a fini. On lève, on replie les pieds, on pousse sur le rail.
    if (!v.to) { v.to = now + .3; v.t0o = now; v.ouvre = v.cond || K[1]; v.de = [v.ouvre.tx - bx, v.ouvre.ty - by]; } if (!v.t0r) rouvrir(v);
    if (!v.t0r) { if (S0(v.to) < 1.3) { surRail(v, C, C.y - by, 0, 0); for (const a of K) if (a !== v.ouvre) a.pose = a === K[0] ? "pushIdle" : "listen"; return; } v.t0r = now; v.y1 = C.y - by; v.x1 = C.x - bx; v.emb = C.dernier || null; if (v.emb) v.emb.embarque = v; v.d2 = K[2] && [K[2].tx - bx, K[2].ty - by]; v.d1 = [K[1].tx - bx, K[1].ty - by]; }
    const s = S0(v.t0r), A = .75, leve = ease((s - A) / .5), pli = ease((s - A - .5) / .45), T1 = A + 1.05, entre = ease((s - T1) / 1.8), T2 = T1 + 1.85, avance = ease(s / A), y = v.y1 + (DEHORS - v.y1) * avance + (DEDANS - DEHORS) * entre, m = (s < A && v.y1 > DEHORS + 1) || (entre > 0 && entre < 1);
    surRail(v, C, y, HAUT * leve, pli); C.x += v.x1 * (1 - avance); C.pusher = K[0]; C.dedans = entre > .5; if (v.emb) { const a = v.emb; place(a, C.x + cos(C.h) * .5, C.y + sin(C.h) * .5, C.h, 700); a.bedZ = 6.4 + C.dz; a.fixed = a.lying = a.on = true; }
    { const a = K[1], D = trace(0, 24, v.d1, ...(v.d1[1] > 30 ? [[5.4, 36.5]] : []), [5.4, 17]); suit(a, v, D, s, O, "care"); if (v.po < .05) a.hide = true; }
    if (s < T2) aux_pieds(K[0], v, y, m); C.rentre = v;
    const ferme = v.model === "ambulance" ? K[0] : v.cond || K[2], de = ferme === K[0] ? [0, 33.8] : [-10.5, 46.5], T2b = T2 + (ferme === K[0] ? 0 : .75), T3 = T2b + hyp(11.4 - de[0], 41 - de[1]) / 24, T4 = T3 + FERME - .2;
    if (ferme !== K[0]) { if (s < T2b) { const d = ferme === K[2] ? v.d2 : null; if (d) suit(ferme, v, trace(0, 22, d, [-10.5, 46.5]), s, -.5, "listen"); else { tenue(ferme, v, -10.5, 46.5, -.5, v.guide || "listen"); faceTo(ferme, C.x, C.y); } } }
    if (s >= T2b && s < T4) { const u = clamp((s - T2b) / (T3 - T2b), 0, 1); fermer(v, ferme, s - T3, ...de); if (u < 1) tenue(ferme, v, de[0] + (11.4 - de[0]) * u, de[1] + (41 - de[1]) * u, Math.atan2(41 - de[1], 11.4 - de[0]), "walk"); }
    if (s >= T4) { v.po = v.pe = 0; v.gyro = false; const D = trace(T4, 26, [0, 35.4], [-F - 2.3, 34.5], [-F - 2.3, y0]); suit(ferme, v, D, s, E); if (s > D.at(-1)[0]) ferme.hide = true; }
    if (ferme !== K[0]) { const D = trace(T2, 23, [0, 33.8], [2, 38], [15.5, 42.5], [F + 3.2, 34], [F + 3.2, y0 + 7], [F + 2.6, y0 + .3, .1], [F - 3.4, y0]), e = D.at(-1)[0]; if (s >= T2) { suit(K[0], v, D, s, O); if (s > e - .3) K[0].siege = 3.4 * ease((s - e + .3) / .3); if (s > e) K[0].hide = true; } v.cab = ease((s - e + .8) / .4) * (1 - ease((s - e - .05) / .4)); }
    if (s > T4 + 2.9) { v.fini = true; v.po = v.pe = v.cab = 0; v.cond = null; carts.delete(c.id); if (v.emb) { v.emb.embarque = null; v.emb.al = 0; v.emb = null; } }
  };
  const rouvrir = (v) => { const a = v.ouvre, s = (now - v.to) / SEC, ap = (v.to - (v.t0o ?? v.to)) / SEC || .1; a.libre = 1; if (s < 0) { v.po = v.pe = 0; const u = clamp(1 + s / ap, 0, 1), d = v.de; tenue(a, v, d[0] * (1 - u), d[1] + (33.7 - d[1]) * u, Math.atan2(33.7 - d[1], -d[0]), "walk"); return; } ouvrir(v, a, s); if (s < 1) return; if (a === v.cond) { suit(a, v, [[1, 0, 40.4], [1.6, -10.5, 46.5], [99, -10.5, 46.5]], s, -.5, v.guide || "listen"); if (s > 1.8) faceTo(a, v.av.x, v.av.y); } else suit(a, v, [[1, 0, 40.4], [1.3, 5.4, 36], [2.1, 5.4, 17], [99, 5.4, 17]], s, S_, "listen"); };

  /** Une ligne brisée, arrondie. */
  const courbe = (Q) => { const p = [Q[0]]; for (let i = 1; i < Q.length - 1; i++) { const [a, b] = Q[i - 1], [x, y] = Q[i], [c, d] = Q[i + 1], la = hyp(a - x, b - y), lb = hyp(c - x, d - y), m = min(26, la * .48, lb * .48), A = [x + (a - x) / la * m, y + (b - y) / la * m], C = [x + (c - x) / lb * m, y + (d - y) / lb * m]; for (let k = 0; k <= 8; k++) { const u = k / 8, v = 1 - u; p.push([v * v * A[0] + 2 * u * v * x + u * u * C[0], v * v * A[1] + 2 * u * v * y + u * u * C[1]]); } } p.push(Q.at(-1)); const c = [0]; for (let i = 1; i < p.length; i++) c.push(c[i - 1] + hyp(p[i][0] - p[i - 1][0], p[i][1] - p[i - 1][1])); return { p, c, b: p.map(() => 0), len: c.at(-1) }; };

  /* ---------- Ceux qui font tourner la maison : on ne les commande pas ---------- */
  // Le manipulateur vient de l'autre côté de la table quand un brancard arrive ou repart ; à deux, on tire le drap.
  const aide = (a, q) => {
    if (q.kind === "radio") return false;      // là, le brancard lui barre le passage
    // Il ne traverse pas la vitre de son pupitre : il en fait le tour par le fond, là où elle s'arrête.
    const v = (q.vitre ??= foule.meuble(q.mod, "vitre") || 0), [x0, y0] = endOf(q.op), T = S.open.find((T) => T.p && ((T.kind === "move" && T.dest === q && T.state === "doing") || (T.kind === "back" && T.place === q && T.state === "doing") || (T.dest === q && S.carts.some((c) => c.rider === T.p && c.mv && c.mv.to === q.side && c.mv.t1 - now < 1.4)))), w = T && folk.get(T.p.id), [sx, sy] = endOf(q.side), ux = cos(q.h), uy = sin(q.h), l = (sx - q.bed[0]) * uy - (sy - q.bed[1]) * ux > 0 ? -1 : 1, X = q.bed[0] + uy * l * 5.4 + ux * .6, Y = q.bed[1] - ux * l * 5.4 + uy * .6;
    const veut = !!w && w.tx != null && (T.kind !== "back" || w.gl != null || now - T.t1 < 1.4), P = (a.tour_ ??= (() => { const p = v ? [[x0, y0], [v[0] + 4.2, v[1] - 3], [v[0] - 4.4, v[1] - 3.6], [X, Y]] : [[x0, y0], [X, Y]], c = [0]; for (let i = 1; i < p.length; i++) c.push(c[i - 1] + hyp(p[i][0] - p[i - 1][0], p[i][1] - p[i - 1][1])); return { p, c, len: c.at(-1), b: p.map(() => 0) }; })());
    a.su ??= 0; if (!veut && a.su <= 0) return false; const s0 = a.su; a.su = clamp(a.su + (veut ? 15 : -13) * dt, 0, P.len); const z = locate(P, a.su); a.ox = z[0] - a.tx; a.oy = z[1] - a.ty; a.lx = a.ox; a.ly = a.oy; a.add = []; if (a.su !== s0) { const s = veut ? 1 : -1; a.pose = "walk"; a.th = Math.atan2(z[3] * s, z[2] * s); a.doing = veut ? "vient aider au transfert" : "retourne à son pupitre"; return true; }
    if (!veut) return true;      // le temps est arrêté pendant qu'il repart : il garde sa pose
    a.pose = "listen"; a.doing = "installe " + T.p.nom; a.th = Math.atan2(w.y - Y, w.x - X); const h = a.th; if (tirer(a, w, -1)) a.th = h; return true;
  };
  const cast = () => {
    const A = (k, role, seed, f, doing, nom, run) => extra.push(actor(k, lookOf(seed, { role, f, age: role ? 38 : 24 + Math.floor(56 * h1(seed * 1.3)), vie: true, nuit: soir(), decor: role ? "" : decor }), h1(seed), { nom, doing, role, run, f, own: true, fond: 1, add: [] })), m = H.byId, PROP = { phoneCall: ["phone"], read: ["tablet"], drink: ["cup"], write: ["clipboard"], souffleCafe: ["cup"], sitCafe: ["cup"], sitMange: ["snack"], sitPhone: ["phone"], sitRead: ["paper"], sitTricote: ["tricot"] }, act = (a, n, d, l) => { a.pose = pick(a, n, d, l); a.add = PROP[a.pose] || []; };
    // Aller et venir d'un lieu à l'autre, au pas.
    const roam = (a, locs, stay, f, ou = null, porte = null) => {
      const w = (a.w ??= { i: 0, t: stay * (.3 + a.seed) }); if (w.P) { w.s += 15 * dt; if (w.s < w.P.len) { const z = locate(w.P, w.s); place(a, ...bord(z[0], z[1]), Math.atan2(z[3], z[2]), 30); a.pose = "walk"; a.add = []; a.held = null; a.charge = null; a.fixed = false; porte?.(a, w.i, w.de); return; } w.P = null; w.t = stay * (.7 + .6 * h1(t)); }
      a.held = null; a.charge = null; stand(a, locs[w.i], 30); f(a, w.i, w); if ((w.t -= dt) < 0 && locs.length > 1) { const j = ou ? ou(w.i) : (w.i + 1 + Math.floor(h1(t * 3) * (locs.length - 1))) % locs.length; if (j === w.i) { w.t = 2; return; } w.de = w.i; w.P = buildPath(H, { from: locs[w.i], to: locs[j] }, 7.4, 4); w.s = 0; w.i = j; } a.give = 7;
    };
    for (const [i, q] of m.hall.spots.adm.entries()) A("adm" + i, "adm", 41 + i * 9, i === 0, "accueille et enregistre", ["Nadia", "Bruno"][i], (a) => { place(a, q[0], q[1], S_); a.fixed = true; let busy = false; const roule = i === 1 && S.garde.seed % 3 === 0; if (roule) { a.sitting = true; a.seatZ = 4.7; a.sup = "Fsoi"; } for (const b of folk.values()) if (b.p?.act && !b.p.mv && !b.p.place && hyp(b.tx - q[0], b.ty - q[1]) < 16 && abs(b.tx - q[0]) < 4) busy = true; if (busy) { a.pose = sin(t * .8 + a.seed) > 0 ? "talk" : "type"; a.add = []; } else act(a, 1, 8, ["type", "type", "phoneCall", "type", "drink"]); if (roule) { a.pose = a.pose === "talk" ? "sitTalk" : a.pose === "type" ? "type2" : "ride"; a.add = []; } });
    { // Le vigile se tient à côté de la porte de la rue, contre le mur.
      const d = H.doors.find((q) => q.ax === "y" && abs(q.y - m.hall.y - AXIS) < 9), l = foule.aSoi(m.hall, /listen/) || H.at("w1", 2.3, [d.x + 5.4, d.y - d.w / 2 - 2.1]); A("guard", "guard", 77, false, "veille sur l'entrée", "Moussa", (a) => { stand(a, l, 30); a.fixed = true; const pas = (t + a.seed * 40) % 47 > 25; a.ox = pas ? -4 : 0; a.oy = pas ? 7 : 0; act(a, 1, 8, ["cross", "idle", "montre", "cross", "phoneCall"]);
        // Il suit des yeux qui passe devant lui, et salue de temps en temps.
        if (a.pose !== "phoneCall" && !a.pas2 && t > (a.voit ?? 0)) { a.voit = t + 2.4; let b = null, m = 34; for (const z of mobiles) { if (z === a || z.tx == null) continue; const d = hyp(z.x - a.x, z.y - a.y); if (d < m) { m = d; b = z; } } if (b) { a.regard = { x: b.x, y: b.y, t0: t, f: t + 2.2, a: b }; if (m < 20 && h1(Math.floor(t / 9) + b.seed) < .3) a.signe = t + 1.1; } } }); extra.at(-1).poste = extra.at(-1).loc = l; }
    for (const [k, i, nom] of [["radio", 1, "Élise"], ["scan", 2, "Omar"], ["irm", 3, "Julie"]]) { for (const [z, q] of H.of(k).entries()) A("manip" + k + z, "manip", 90 + i * 13 + z * 41, z ? i === 2 : i !== 2, "", z ? ["", "Adil", "Coralie", "Rémi"][i] : nom, (a) => { stand(a, q.op); a.fixed = true; a.ox = a.oy = 0; a.tenait = a.prise; a.prise = false; if (aide(a, q)) return; const dn = S.down[q.mod.id] > now; if (dn) act(a, 1, 9, ["phoneCall"]); else if (q.busy) act(a, 1, 9, ["type"]); else act(a, 1, 10, ["type", "read", "drink", "look", "type", "montre"]); a.doing = dn ? "appelle le dépannage" : q.busy ? "surveille l'examen" : "prépare l'examen suivant"; }); }
    // Au bloc, l'équipe de chirurgie : elle attend en retrait pendant les transmissions, puis elle opère, sous le scialytique.
    for (const [j, q] of H.of("bloc").entries()) {
      const [bx, by] = q.bed, scene = (a) => {
        const p = q.who, w = p && folk.get(p.id); a.add = ["scrubcap", "mask", "gloves", "apron"]; a.fixed = true; a.ox = a.oy = 0; a.tenait = a.prise; a.prise = false;
        if (p && p.st === "bloc" && p.bed === q && w?.lying && !w.pas) { a.hide = false; return { w, T: !(p.opM > 0 && now < p.opT + p.opM) }; } if (a.hide || a.tx == null || (a.al -= 5 * dt) <= 0) { a.hide = true; a.tx = null; a.al = 0; } return null;
      };
      A("chir" + j, "med", 611 + j * 29 + S.garde.seed % 17, h1(j + S.garde.seed) < .5, "opère, avec l'équipe de chirurgie", "", (a) => {
        const r = scene(a); if (!r) return; const { w, T } = r; place(a, bx - 5, by - .4, E, 30); if (T) { a.ox = -3.6; a.oy = 10; a.pose = "listen"; if (!a.pas2) faceTo(a, w.tx, w.ty); return; } a.pose = "coud"; if (a.pas2) return; a.act.sync = t; const c = (t / 7 + a.seed) % 1 < .4, u = (t / 1.9) % 1, f = c ? 0 : ease((u - .34) / .28) * (1 - ease((u - .78) / .22));
        a.add.push(c ? "scalpel" : "aiguille"); prendre(a, surLui(w, 1.4, -1, 2.9, OU[0]), surLui(w, .5 + (c ? .4 * sin(t * 1.6) : 0), -.7, 3.2 + 1.8 * f, OU[1]));
      });
      A("pans" + j, "as", 641 + j * 31 + S.garde.seed % 19, h1(j * 2 + S.garde.seed) < .7, "prépare les instruments", "", (a) => { const r = scene(a); if (!r) return; const l = q.foot, e = endOf(l), M = foule.meuble(q.mod, "inox"); place(a, e[0], e[1], l.h, 30); if (r.T) a.ox = 5.4;
        // Pendant l'opération, elle prépare à la table d'instruments, à une longueur de bras ; la deuxième équipe garde le pied du lit.
        if (!r.T && M && !H.places.some((z) => z.mod === q.mod && z !== q && z.who?.opM > 0 && z.id < q.id)) { a.ox = M[0] + M[2][2] / 2 - e[0]; a.oy = M[1] + M[2][3] + 4.2 - e[1]; a.th = N; a.pose = a.pas2 ? "walk" : pick(a, 1, 5, ["care", "look", "care", "care"]); return; } a.pose = pick(a, 1, 5, ["care", "look", "care", "listen"]); if (a.pose === "listen") faceTo(a, bx, by); });
    }
    if (m.labo) A("lab", "lab", 133, true, "analyse les prélèvements", "Agnès", (a) => roam(a, [m.labo.spots.bench, m.labo.spots.desk], 13, (b, i) => { if (i) act(b, 1, 9, ["type"]); else { act(b, 2, 6, ["care", "exam", "write"]); if (b.pose !== "write") b.add = ["tubes"]; } }));
    if (m.pharma) { const q = m.pharma.spots, I = q.in.in, L = q.shelf.map(([x, y]) => ({ n: q.in.n, h: N, in: [...I.slice(0, 3), [x, y + 1.2]] })).concat([foule.aSoi(m.pharma, /care/), q.in].filter(Boolean)); A("pharma", "lab", 151, false, "prépare les traitements", "Victor", (a) => roam(a, L, 8, (b, i) => act(b, 1, 5, i === L.length - 1 ? ["type"] : ["look", "write"]))); }
    if (m.kine) A("coach", "manip", 171, true, "", "Clara", (a) => { const q = H.of("kine")[0], w = q?.who?.act ? folk.get(q.who.id) : null, c = m.kine.spots.coach; if (w && w.held === "bars") { place(a, c.in[2][0], w.ty + 2, O, 20); faceTo(a, w.tx, w.ty); a.pose = "talk"; a.add = []; a.doing = "fait marcher " + w.nom; } else { stand(a, c, 20); act(a, 1, 9, ["write", "look", "drink", "etire", "write"]); a.doing = "prépare la prochaine séance"; } });
    const g0 = S.garde.seed, canape = (z) => foule.sieges(z).filter((q) => q[3] === 4.3).slice(0, 2), Cp = m.pause ? canape(m.pause) : [], Cf = m.familles ? canape(m.familles) : [];
    if (Cp.length > 1) for (const i of [g0 % 2]) A("pause" + i, i ? "manip" : "as", 201 + i * 17, !!i, "fait sa pause", ["Olivier", "Maude"][i], (a) => { a.act.toward = i ? 1 : -1; assis(a, ...Cp[i]); const u = h1(Math.floor(t / 9) * 1.7 + S.garde.seed); if (soir() && u < .45) { a.pose = "sitSleep"; a.add = []; } else if (u > .75) { a.pose = "sitVoisin"; a.add = []; } else act(a, i, 9, ["sitCafe", "sitTalk", "sitMange", "sitPhone", "sitCafe"]); });
    if (m.patio?.spots.flaner) A("patio", null, 311 + S.garde.seed % 40, true, "prend l'air dans le patio", "", (a) => roam(a, m.patio.spots.flaner, 11, (b, i) => act(b, i, 8, ["phoneCall", "idle", "look"])));
    if (Cf.length > 1) for (const i of [g0 % 2]) A("fam" + i, null, 341 + i * 19 + S.garde.seed % 30, !i, "attend des nouvelles d'un proche", "", (a) => { a.act.toward = i ? 1 : -1; a.act.moue = 1; assis(a, ...Cf[i]); const u = h1(Math.floor(t / 12) * 2.3 + S.garde.seed); if (soir() && u < .5) { a.pose = "sitSleep"; a.add = []; } else act(a, i, 10, ["sitTalk", "sitCoudes", "sitCafe", "sit", "sitTalk"]); });
    // La maison tourne : le linge, les repas, les livraisons, les fleurs, un enfant qui joue. Personne d'ici ne touche au jeu, et tous restent à l'écart des brancards.
    choses = []; const pose = (q) => (choses.push(q), q), lits = (re) => H.places.filter((q) => q.ward && re.test(q.mod.id));
    const libre = (q) => !q.who && !q.busy && !q.dirty && !q.cartOf && !S.open.some((T) => T.place === q || T.dest === q);
    { // On refait un lit vide : la pile de linge, puis la couette que l'on lisse.
      const z = m.reserve || m.logis, L = lits(/^(med|chir|cardio)/), l0 = z && (foule.aSoi(z, /care|drink/) || foule.seuil(z)), Q = L.map((q) => pose({ m: "duvet", x: q.bed[0], y: q.bed[1], z: FL + q.z * .55 + .1, h: q.h, o: { a: 0, sz: .45, duo: ["#BFE6D0", "#FFFFFF"] } }));
      if (L.length && l0) A("linge", "as", 701 + g0 % 30, g0 % 2 > 0, "change les draps", "Ginette", (a) => {
        for (const [i, q] of L.entries()) if (Q[i].o.a && !(a.w?.i === i + 1 && !a.w.P)) Q[i].o.a = libre(q) ? max(0, Q[i].o.a - .02 * dt) : 0;
        roam(a, [l0, ...L.map((q) => q.ide)], 11, (b, i, w) => { if (!i) { act(b, 1, 5, m.reserve ? ["look", "care"] : ["souffleCafe", "drink"]); return; } if (!libre(L[i - 1])) { w.t = 0; b.pose = "idle"; b.add = []; return; } const o = Q[i - 1].o; o.a = min(1, o.a + .16 * dt); b.fixed = true; b.pose = o.a < 1 ? "wipe" : "care"; b.add = []; }, (i) => { if (i) return 0; const c = L.map((q, k) => k + 1).filter((k) => libre(L[k - 1])); return c.length ? c[Math.floor(h1(t * 3) * c.length)] : 0; }, (b, i) => { if (i) { b.pose = "porter"; b.charge = { m: "linge" }; } });
      });
    }
    const jour = !soir(); if (jour) { // Le chariot des repas attend contre le mur ; les plateaux vont d'un lit à l'autre.
      const z = [m.med, m.chir, m.geria].filter(Boolean)[g0 % 3] || m.med || m.chir || m.geria, L = z ? H.places.filter((q) => q.ward && q.mod === z) : [];
      const c = L.length && z.spots.repas?.[0], lr = c && z.spots.repasPorteur; if (c && lr) { pose({ m: "repas", x: c[0], y: c[1], h: z.cap(E) }); A("repas", "adm", 731 + g0 % 30, g0 % 3 > 0, "distribue les repas", "Rosalie", (a) => roam(a, [lr, ...L.map((q) => q.ide)], 7, (b, i, w) => { b.add = []; if (!i) { b.pose = "care"; return; } const p = L[i - 1].who, v = p && folk.get(p.id); if (!v || v.visit || S.open.some((T) => T.p === p && T.state === "doing")) { w.t = min(w.t, .5); b.pose = "idle"; return; } b.pose = w.t > 4 ? "care" : "talk"; if (w.t > 4) b.charge = { m: "plateau", bas: 1 }; faceTo(b, v.tx, v.ty); }, (i) => { if (i) return 0; const c = L.map((q, k) => k + 1).filter((k) => L[k - 1].who && !folk.get(L[k - 1].who.id)?.visit); return c.length ? c[Math.floor(h1(t * 3) * c.length)] : 0; }, (b, i) => { if (i) { b.held = "tray"; b.charge = { m: "plateau" }; } })); }
    }
    const tap = m.pedia && foule.aSoi(m.pedia, /play/); if (tap && jour) { // Un petit construit une tour sur le tapis ; il la refait quand elle tombe.
      const [X, Y] = m.pedia.v ? [endOf(tap)[0] - 2.6, endOf(tap)[1] + 2.4] : [endOf(tap)[0] + 2.4, endOf(tap)[1] - 2.6],      // de côté : on voit aussi qui dessine
         C = ["#F4796B", "#FFD66B", "#5BB7E5", "#7CC68D"].map((hex, i) => pose({ m: "slab", x: X + 3, y: Y - 1.6, z: 0, h: .3 * i, o: { hex, sx: .13, sy: .13, sz: .13 } }));
      const kid = actor("joue", lookOf(747 + g0 % 40, { age: 5, f: g0 % 2 > 0, vie: true, nuit: soir(), decor }), h1(g0 * 1.9), { nom: "", doing: "joue par terre", f: g0 % 2 > 0, own: true, fond: .6, add: [], run: (a) => { place(a, X, Y, -.4); a.fixed = true; a.r = 0; a.on = true; a.pose = "play"; a.add = []; const u = (t * .07 + a.seed) % 1; for (const [i, c] of C.entries()) { const e = ease((u - .12 - .17 * i) / .08), k = u > .93 ? ease((u - .93) / .05) : 0; c.z = FL + 1.3 * i * e * (1 - k); c.x = X + 3 + (1 - e) * (1.2 * cos(i * 1.9)) + k * 1.6 * cos(i * 2.3); c.y = Y - 1.6 + (1 - e) * (1.9 * sin(i * 1.9)) + k * 1.6 * sin(i * 2.3); } } }); extra.push(kid);
    }
    if (jour) { // Un visiteur arrive de la rue, un bouquet à la main, et repart les mains vides.
      const L = lits(/^(mater|mere|med|chir|geria)/); if (L.length) A("fleurs", null, 761 + g0 % 40, g0 % 2 < 1, "apporte des fleurs", "", (a) => roam(a, [foule.dehors(), ...L.map((q) => q.pat)], 12, (b, i, w) => { b.add = []; if (!i) { b.pose = w.t > 3 ? "phoneCall" : "idle"; b.add = w.t > 3 ? ["phone"] : ["bouquet"]; return; } const p = L[i - 1].who, v = p && folk.get(p.id); if (!v || S.open.some((T) => T.p === p && T.state === "doing")) { w.t = min(w.t, .5); b.pose = "idle"; return; } b.pose = pick(b, 1, 5, ["talk", "listen"]); if (w.t > 6) { b.pose = "drink"; b.add = ["bouquet"]; } faceTo(b, v.tx, v.ty); }, (i) => { if (i) return 0; const c = L.map((q, k) => k + 1).filter((k) => L[k - 1].who && !S.open.some((T) => T.p === L[k - 1].who)); return c.length ? c[Math.floor(h1(t * 3) * c.length)] : 0; }, (b, i) => { if (i) { b.held = "sip"; b.add = ["bouquet"]; } }));
    }
    if (m.pharma) { // Le livreur pose son carton à la pharmacie ; une infirmière y regarnit son chariot de soins.
      const z = m.pharma, c0 = foule.pan(z, 0) || [z.x + 5, z.y + 40], c1 = foule.pan(z, z.w) || [z.x + z.w - 5, z.y + 40], P = [0, 1, 2].map((i) => pose({ m: "slab", x: c0[0] - 1.6, y: c0[1], z: FL + 2.7 * i, h: .06 * (i - 1), o: { hex: ["#D9A867", "#CF9A58", "#E0B47A"][i], sx: .42, sy: .36, sz: .27, a: i ? 0 : 1 } })); let n = 1;
      A("livreur", null, 787 + g0 % 40, false, "livre la pharmacie", "", (a) => roam(a, [foule.depose(), { ...foule.seuil(z), h: O, in: [...foule.seuil(z).in, [c0[0] + 4.4, c0[1] - 2.6]] }], 9, (b, i, w) => { b.add = ["casquette"]; if (!i) { b.pose = pick(b, 1, 5, ["read", "idle"]); if (b.pose === "read") b.add.push("phone"); b.bon = 1; if (b.al > .9) n = 1; return; } if (b.bon) { b.bon = 0; n = min(3, n + 1); } b.pose = w.t > 6 ? "care" : pick(b, 1, 4, ["write", "listen"]); if (b.pose === "write") b.add.push("clipboard"); }, null, (b, i) => { b.add = ["casquette"]; if (i) { b.pose = "porter"; b.charge = { m: "slab", o: { hex: "#D9A867", sx: .4, sy: .34, sz: .27 } }; } })); extra.at(-1).suite = () => { for (const [i, q] of P.entries()) q.o.a = clamp(q.o.a + (i < n ? 6 : -1) * dt, 0, 1); }; if (!jour) extra.pop();
      pose({ m: "cart", x: c1[0] + 1.4, y: c1[1] + .6, h: E, o: { hex: "#8FCFE3" } }); A("regarnit", "as", 811 + g0 % 30, g0 % 5 > 1, "regarnit le chariot de soins", "Maïté", (a) => { place(a, c1[0] + 1.4, c1[1] - 5, S_, 30); a.fixed = true; act(a, 1, 5, ["care", "care", "write", "look"]); });
    }
    const frigo = m.pause && foule.meuble(m.pause, "fridge"); if (frigo && jour) { // Le frigo de la salle de pause est encore en panne.
      pose({ m: "slab", x: frigo[0] - 1.6, y: frigo[1] + 9, h: .4, o: { hex: "#E5484D", sx: .4, sy: .2, sz: .18 } }); A("technicien", null, 829 + g0 % 30, false, "répare le frigo", "Gérard", (a) => { place(a, frigo[0] + 3.2, frigo[1] + 9, N); a.fixed = true; a.pose = pick(a, 1, 5, ["care", "look", "care", "wipe"]); a.add = ["casqueC", "gloves"]; });
    }
    if (m.mater) { // Un jeune père berce le sien au pied des lits.
      const z = m.mater, bb = actor("bb", lookOf(877 + g0 % 30, { age: 0, vie: true }), .4, { al: 1, f: g0 % 2 > 0, p: { info: { age: .1 } } }); A("pere", null, 871 + g0 % 30, false, "berce son bébé", "", (a) => roam(a, H.places.filter((q) => q.mod === z).slice(0, 2).map((q) => ({ ...q.foot, h: q.mod.cap(S_) })), 16, (b) => { b.bebe = bb; b.pose = "berce"; b.add = []; }, null, (b) => { b.bebe = bb; b.pose = "porter"; }));
    }
    const dist = m.cafet?.spots.distrib; if (dist) A("distrib", null, 893 + g0 % 40, g0 % 2 < 1, "hésite devant le distributeur", "", (a) => roam(a, [dist, foule.seuil(m.cafet)], 13, (b, i, w) => { b.add = []; b.pose = i ? "drink" : w.t > 9 ? "look" : "buy"; if (i) b.add = ["cup"]; }));
  };

  /* ---------- Le dessin ---------- */
  const pal = (o, cols) => { for (let j = 0; j < 8; j++) { const c = cols[j] || WHITE, q = o + (48 + j) * 4; R[q] = c[0]; R[q + 1] = c[1]; R[q + 2] = c[2]; R[q + 3] = 1; } }, solid = (o, hex) => { const c = rgb(hex); for (let q = o + 192; q < o + 224; q += 4) { R[q] = c[0]; R[q + 1] = c[1]; R[q + 2] = c[2]; R[q + 3] = 1; } };
  const roomDim = (x, y) => { if (x < 0) return 0; const m = H.modAt(x, y); return !m ? (H.rects.some((q) => x > q[0] && x < q[2] && y > q[1] && y < q[3]) ? 2 + gl.hall : 0) : m.id === "patio" && y < m.y + 46 ? 0 : 2 + ((m.v ? x - m.x : y - m.y) > 47 ? gl.hall : dims.get(m) || 0); };
  const row = (al, ink, fz, x, y) => { const o = gl.row(al, ink, fz); if (o >= 0 && !muet) R[o + 227] = roomDim(x, y); return o; };
  const thing = (name, x, y, z, h, { hex = null, a = 1, sx = 1, sy = sx, sz = sx, nb = 1, sh = true, ink = 1, duo = null } = {}) => { if (muet) return -1; const o = row(a, ink, floorZ(x, y), x, y); if (o < 0) return -1; writeRigid(R, o, x, y, z, h, sx, sy, sz, nb); if (hex) solid(o, hex); if (duo) pal(o, [WHITE, WHITE, WHITE, WHITE, WHITE, WHITE, rgb(duo[1]), rgb(duo[0])]); gl.draw(name, o, sh); return o; };
  const HIDE = { crutches: /^(sit|lie|ride|recl)/, cane: /^(sit|lie|ride|recl)/, teddy: /^lie/, haricot: /^(sitPhone|sitRead|liePhone|lieRead|sitCoudes|sitEtire)/, sachet: /^(sitPhone|sitRead|lie)/, solaires: /^lie/, mouchoir: /^(sitPhone|sitRead|lie)/, caneG: /^(sit|lie|ride|recl)/, survie: /^(sit|lie|ride|recl|prop)/, canneB: /^(sit|lie|ride|recl|prop)/, sacCube: /^(sit|lie|ride|recl|prop)/, backpack: /^(ride|prop)/ }, MARCHE = { walk: 1, court: 1, canneBlanche: 1, porter: 1, limp: 1, crutch: 1, push: 1, cloche: 1, traine: 1, petit: 1, raide: 1, canne: 1, roule: 1, avion: 1 };
  // Ce que la salle répond : assis, debout.
  const ECHO = { rire: ["sitRire", "papote"], soupir: ["sitSoupir", "hausse"], bravo: ["sitBravo", "applaudit"], ola: ["sitOla", "youpi"], salut: ["sitSalut", "wave"], chut: ["sitDoigt", "doigt"], respire: ["sitSoupir", "respire"], hausse: ["sitSoupir", "hausse"] }, CALME = /^(idle|listen|cross|montre|baille|read|write|type2?|papote|talk|drink|souffleCafe|etire|etireDos|gel|look|sit|sitPhone|sitRead|sitCross|sitWatch|sitCoudes|sitEtire|sitMange|sitTricote|sitCafe|sitVoisin|sitTalk|sitTap)$/;
  // Les figurants sont peints en retrait : des couleurs plus pâles, un trait plus fin. L'équipe et les patients restent francs.
  const FOND = [.9, .925, .945], estompe = (cols, k) => cols.map((c) => [c[0] + (FOND[0] - c[0]) * k, c[1] + (FOND[1] - c[1]) * k, c[2] + (FOND[2] - c[2]) * k]);
  // Le dossier est réglé selon l'endroit et l'état, pas selon ce que fait le patient : il ne se relève pas pour lire puis se rallonger.
  const dos = (a) => { const p = a.p, b = p?.bed, v = p?.cardiac || p?.st === "bloc" || b?.tube != null || b?.kind === "radio" || b?.kind === "bloc" || (p && gravVue(p) === 4 && !p.stable) || SIGNS[p?.info.motif]?.out_ ? .1 : b?.fixed || a.borde ? .3 : !b && (p?.cart?.pro || a.own) && h1(a.seed * 3.1) < .45 ? .95 : .5;      // sur le brancard des secours, un sur deux préfère être assis
    return (a.dos = a.dos == null ? v : a.dos + clamp(v - a.dos, -.18 * dt, .18 * dt)); };
  const pareils = (a, b) => { if (a === b) return true; if (a.length !== b.length) return false; for (let i = 0; i < a.length; i++) if (a[i] !== b[i]) return false; return true; };
  // Le même corps qu'à l'image d'avant, là où il en est.
  const LOIN = 1.35, MOYEN = 2.2, PRES = 2.6, BIJOU = /^(mouth|montre|boucles|bracelet|glasses|taches|rides|cils|boutons|catheter|cicatrice|cernes|dentaire|aides|imprime|phone|serretete)/, MENU = /^(hands|mouth|montre|boucles|bracelet|glasses|stetho|taches|rides|cils|boutons|catheter|cicatrice|cernes|dentaire|aides|imprime|phone|paper|besace|beard|moustache|serretete)/, PORTE_OMBRE = /^(head|torso|legs|coat|gown|skirt|dress|tunic|duvet|blanket|bag|backpack|crutches)/;
  const SOUS = /^(legs|gown|cast|botte|splint|band[KC])/, ombres = new Map(), ombre = (m) => { let v = ombres.get(m); if (v == null) ombres.set(m, (v = PORTE_OMBRE.test(m))); return v; };
  const visibles = (l, ps) => l.filter((n) => !(HIDE[n] && HIDE[n].test(ps)));
  /** Ce qu'il porte, et ce qui y fait de l'ombre (0 jamais, 1 toujours, -1 de près). Cherché une fois, gardé tant que rien ne change. */
  const habits = (a, add, ps, vue_, duvet) => {
    const k = a.tenue_, assis = a.sitting || /^(sit|ride|recl|prop)/.test(ps); if (k && k.ps === ps && k.vue_ === vue_ && k.duvet === duvet && k.gown === a.gown && k.assis === assis && k.look === a.look && k.wear === a.look.wear && pareils(k.add, add)) return k;
    let w = visibles(dress(a.look, { gown: a.gown, add: add.filter((n) => n !== "rollator"), assis }), ps); if (add.includes("scrubcap")) w = w.filter((n) => !/^(hair|calot|veil|coat|tunic|stetho|sleeves|serretete|casque|bonnet)/.test(n)); if (vue_) w = w.filter((n) => !(vue_ > 1 ? MENU : BIJOU).test(n));
    return (a.tenue_ = { ps, vue_, duvet, gown: a.gown, assis, look: a.look, wear: a.look.wear, add, w, ombres: w.map((m) => (duvet && SOUS.test(m) ? 0 : ombre(m) && (vue_ < 2 || m !== "head") ? 1 : -1)) });
  };
  // La couette d'un patient couché : dessinée avec lui à chaque image, même quand son corps vient de la mémoire.
  const couette = (a, z) => thing("duvet", a.tx, a.ty, z, a.p?.bed?.h ?? a.th, { a: a.duv, sz: 1 + .012 * sin(t * 1.9 + a.seed * 9), duo: [["#A9C8FA", "#BFE6D0", "#FFD9AE", "#D9C8F7"][Math.floor(a.seed * 4)], "#FFFFFF"] });
  const redit = (a, z) => {
    a.dd = (a.dd || 0) + dt; a.dm = (a.dm || 0) + a.moved; if (muet) { if (a.x - a.mem0 || a.y - a.mem1) { a.body.hx += a.mx; a.body.hy += a.my; } return; } const o = row(a.al, 1.2 - .5 * a.fond, z, a.x, a.y); if (o < 0) return; pal(o, a.palf); R.set(a.mem, o); const dx = a.x - a.mem0, dy = a.y - a.mem1;
    if (dx || dy) { for (let i = o + 3; i < o + 192; i += 12) { R[i] += dx; R[i + 4] += dy; } a.body.hx += a.mx; a.body.hy += a.my; } for (const m of a.wl) gl.draw(m, o, (ech > PRES || (ombre(m) && (ech > LOIN || m !== "head"))) && !(a.duv && SOUS.test(m))); if (a.bou) gl.draw(a.bou, o, false); if (a.duv) couette(a, z);
  };
  /** Du drap à la barre, d'une prise à l'autre : les mains y vont en un tiers de seconde, elles ne sautent pas. */
  const passeMain = (a, g, src) => { if (!g) { a.gs = 0; a.gf = null; return null; } if (a.gs && a.gs !== src && a.gd) { a.gf = a.gd; a.gt = 0; } a.gs = src; if (a.gf) { a.gt += dt; const u = ease(a.gt / .35); if (u >= 1) a.gf = null; else g = g.map((p, i) => p.map((v, j) => a.gf[i][j] + (v - a.gf[i][j]) * u)); } a.gd = g.map((p) => [...p]); return g; };
  const person = (a) => {
    if (a.hide || a.tx == null) return; const ht = a.haut || 0; if (a.porte) { if (!a.par) { a.body.hx = a.x; a.body.hy = a.y; a.body.hz = 12; } return; } const z = floorZ(a.x, a.y) + ht; a.off = !vis(a.x, a.y, 18); if (a.off || a.al <= .02) { a.body.hx = a.x; a.body.hy = a.y; a.body.hz = z + 13; return; }
    // Quand toute une foule tient à l'écran, un figurant immobile n'est recalculé qu'une image sur quatre ; entre-temps on le redessine tel quel.
    montres++; if (a.fond && dense && a.mem && a.mps === a.pose && pareils(a.madd, a.add) && !a.bubble && !a.echo && !a.regard && !a.charge && !a.kart && !a.mop && !a.roue && !a.ch && !a.bebe && !a.prise && a.moved < .02 && abs(a.vh || 0) < .4 && (a.tour = ((a.tour ?? Math.floor(a.seed * 4)) + 1) % (ech && ech < MOYEN ? 6 : 4))) return redit(a, z);
    // De très loin, tous les figurants : le corps avance à chaque image, le pas se recalcule une image sur trois.
    if (a.fond && a.mem && a.mloin && ech && ech < MOYEN && a.mps === a.pose && !a.charge && !a.kart && !a.mop && !a.roue && !a.ch && !a.bebe && !a.prise && a.moved < 3 && (a.tour = ((a.tour ?? Math.floor(a.seed * 3)) + 1) % (ech < LOIN ? 3 : 2))) return redit(a, z);
    const A = a.act; A.seatZ = a.seatZ; A.bedZ = a.bedZ + (a.p?.choc && t - a.p.choc < .34 ? 1.5 * sin(PI * (t - a.p.choc) / .34) : 0); A.back = a.lying ? dos(a) : 0; A.grip = passeMain(a, a.grip || (a.prise ? a.mains : null), a.grip ? 1 : 2); A.tuck = a.borde || (a.lying && !a.pas && !a.sol && !!a.p?.bed?.ward && !a.p.belly && !a.p.cardiac); A.gaze = !a.lying && a.face ? clamp(wrap(Math.atan2(a.face.y - a.y, a.face.x - a.x) - a.h), -.9, .9) : null; if (a.hop) { A.hop = a.hop; a.hop = 0; }
    { const q = a.regard; if (q && t > q.f) a.regard = null; else if (q && t > q.t0 && !a.lying && !a.prise) A.gaze = clamp(wrap(Math.atan2((q.a?.y ?? q.y) - a.y, (q.a?.x ?? q.x) - a.x) - a.h), -.95, .95); }
    let ps = a.pose, tient = a.held; { const e = a.echo; if (e && t > e.f) a.echo = null; else if (e && t > e.t0 && ECHO[e.quoi] && CALME.test(ps) && !a.prise && a.moved < .05 && !(a.p && !a.calme)) { ps = ECHO[e.quoi][a.sitting ? 0 : 1]; tient = null; } }
    if (a.signe > t && !tient && !a.grip && !a.charge && !a.bebe && (ps === "walk" || ps === "idle") && !a.act.mal) tient = "salut"; if (!MARCHE[ps] && !a.lying && !a.sitting && !a.grip && (a.pas2 || hyp(a.ex, a.ey) > 1.2)) ps = a.bebe ? "porter" : a.brisk ? "court" : "walk";
    // Qui balaie d'une canne, qui parle avec les mains : la même vie, un autre geste.
    const tr = a.look.trait; if (tr === "canne" && !a.gown && !a.bebe) ps = ps === "walk" || ps === "petit" ? "canneBlanche" : ps === "idle" ? "canneArret" : ps; else if (tr === "signe") ps = ps === "talk" || ps === "papote" ? "signe" : ps === "sitTalk" || ps === "sitVoisin" ? "sitSigne" : ps; A.bebe = !!a.bebe; const deb = !a.lying && !a.sitting && !a.on; if (deb && a.add.includes("crutches")) { if (ps === "walk") ps = "crutch"; else if (ps === "idle") ps = "crutchIdle"; } const rol = deb && a.add.includes("rollator"); a.rol = clamp((a.rol || 0) + (rol ? 4 : -4) * dt, 0, 1); if (rol && ps === "walk") ps = "roule"; if (a.grip && MARCHE[ps] && ps !== "push" && ps !== "court") ps = "walk";
    if (rol) { const c = cos(a.h), n = sin(a.h), q = (l) => [a.x + c * 2.5 + n * l, a.y + n * 2.5 - c * l, z + 8.1]; A.grip = [q(2.3), q(-2.3)]; } A.mainsPrises = a.prise;
    // De quel côté va-t-on, vu du corps : devant, derrière, de côté. Les pas suivent.
    const ux = cos(a.h), uy = sin(a.h), vf = a.mx * ux + a.my * uy, vl = a.mx * uy - a.my * ux, D = (a.dir ??= [0, 1]), rec = vf < -.35 * abs(vl) ? true : vf > .35 * abs(vl) ? false : !!a.rec, l = hyp(vf, vl); a.rec = rec;
    if (l > .02) { const g = rec ? -1 : 1, k = min(1, 14 * dt); D[0] += (vl / l * g - D[0]) * k; D[1] += (vf / l * g - D[1]) * k; } const debout = !a.lying && !a.sitting && !a.on && !/^(sit|lie|ride|recl|prop|play|crutch|essaie|cloche)/.test(ps); A.cote = debout ? min(1, abs(D[0])) : 0;
    const dt2 = dt + (a.dd || 0), pas_ = a.moved + (a.dm || 0); a.dd = a.dm = 0; animate(a.body, A, ps, dt2, rec ? -pas_ : pas_, /^(lie|sit|ride|recl)/.test(ps) ? (a.sitting ? tient : null) : tient);
    if (debout) {
      poser(a.body, A, a.x, a.y, a.h, dt2, !!MARCHE[ps], D, rec); const q = a.body.cur, v = a.body.sp, k = min(1, 8 * dt);
      // Le regard part le premier, le corps se penche dans le virage, en avant quand il part, en arrière quand il s'arrête.
      a.lead = (a.lead || 0) + (clamp(wrap(a.th - a.h) * .9 + a.vh * .1, -.75, .75) - (a.lead || 0)) * k; a.pen = (a.pen || 0) + (clamp(a.vh * v * .0022, -.15, .15) - (a.pen || 0)) * k; a.vit = (a.vit ?? v) + (v - (a.vit ?? v)) * min(1, 5 * dt); if (A.gaze == null) q[G.NW] += a.lead; q[G.CR] -= a.pen; q[G.CP] += clamp((v - a.vit) * .02, -.12, .16); if (MARCHE[ps]) { a.cp_ = (a.cp_ ?? q[G.CP]) + (q[G.CP] - (a.cp_ ?? q[G.CP])) * min(1, 9 * dt2); q[G.CP] = a.cp_; } else a.cp_ = null;
    } else lacher(a.body); if (a.recul) a.body.cur[G.CP] -= .12;
    const o = row(a.al, a.fond ? 1.2 - .5 * a.fond : 1.2, z, a.x, a.y); if (o < 0) return; const cols = a.fond ? (a.palf ??= estompe(a.look.pal, .3 * a.fond)) : teinter(a.look.pal, a.teint, a.tk); if (!muet) pal(o, a.gown && (a.look.enceinte || a.add.includes("belly")) ? [cols[0], cols[1], rgb("#CFE8F5"), ...cols.slice(3)] : cols); if (ht > 2 || a.cel) R[o + 227] = 2; writeBody(R, o, a.body, A, a.x, a.y, z, a.h); const loin = ech > 0 && ech < LOIN, moyen = ech > 0 && ech < MOYEN; if (a.fond && (dense || moyen)) { (a.mem ??= new Float32Array(192)).set(R.subarray(o, o + 192)); a.mem0 = a.x; a.mem1 = a.y; a.mps = a.pose; a.madd = a.add; a.mloin = moyen; } const add = visibles(a.add, ps); const duvet = A.tuck; a.duv = duvet ? min(1, (a.duv ?? 1) + 2.5 * dt) : 0; if (a.lying && a.cover && !duvet) add.push("blanket"); if (duvet) couette(a, z);
    if ((decor === "grippe" || rares.est("grippe")) && !a.look.kid && !a.lying && (a.s || a.p || a.run) && a.seed > .25 && !add.includes("mask")) add.push("mask"); if (!a.role && !a.gown && !a.lying && ((decor === "match" && a.seed < .7) || (decor === "verglas" && a.x < -4))) add.push("scarf");
    if (a.rol > .02 && a.p) thing("rollator", a.x + cos(a.h) * 4.7, a.y + sin(a.h) * 4.7, z, a.h, { a: a.rol * a.al }); const { w, ombres: om } = habits(a, add, ps, loin ? 2 : moyen ? 1 : 0, duvet); if (!muet) { const pres = !ech || ech > PRES; for (let i = 0; i < w.length; i++) gl.draw(w[i], o, om[i] > 0 || (pres && om[i] < 0)); } const bou = a.body.cur[G.MO] > .3 ? "mouthO" : a.body.moue > 1.5 ? "mouthZ" : "mouth"; if (!loin && !muet) gl.draw(bou, o, false); if (a.fond) { a.wl = w; a.bou = loin ? null : bou; }
    // Le plâtre ou le pansement en train de se faire : le même corps, une seconde fois, qui apparaît peu à peu ; la poudre vole.
    if (a.nait?.l.length) {
      const q = row(a.al * a.nait.e, 1.2, z, a.x, a.y); if (q >= 0) { R.copyWithin(q, o, o + 224); for (const n of a.nait.l) gl.draw(n, q, false); }
      const v = a.body.mains, j = zoneDe(a.p) === "jambe" ? 9 : 0; if (a.nait.poudre && a.nait.e < 1 && v) for (let k = 0; k < 3; k++) { const f = (t * .8 + k / 3) % 1; thing("dot", v[j] + 1.4 * sin(k * 2.4), v[j + 1] + 1.4 * cos(k * 2.4), v[j + 2] + 1 + 4 * f, 0, { hex: "#FFFFFF", sx: .1 + .12 * f, a: .8 * (1 - f), sh: false, ink: 0 }); }
    }
    if (a.bebe) { const q = a.bebe, c = a.body.creux, B = q.body; if (c) { B.hx = c[0]; B.hy = c[1]; B.hz = c[2] + 1; const n = row(min(a.al, q.al), 1.1, z, a.x, a.y); if (n >= 0) { { const e = .92 + .14 * min(2, q.p.info.age); const cri = q.act?.mal === "pleure" ? min(1, 2.4 * max(0, sin(t * 1.15 + q.seed * 6) + .35)) : 0; writeRigid(R, n, c[0], c[1], c[2] + .12 * cri * abs(sin(t * 9)), a.h + PI / 2 + .09 * cri * sin(t * 17), e, e, e, 2);
      // Il pleure par vagues : il gigote, et les larmes sautent de chaque côté.
      if (cri > .05) for (let i = 0; i < 4; i++) { const u = (t * 1.5 + i / 4) % 1, s = i % 2 ? 1 : -1, H1 = [c[0] + cos(a.h + PI / 2) * -2.1 * e, c[1] + sin(a.h + PI / 2) * -2.1 * e]; thing("dot", H1[0] + cos(a.h) * s * (.9 + 2.2 * u), H1[1] + sin(a.h) * s * (.9 + 2.2 * u), c[2] + 1.4 + 3.4 * u - 4 * u * u, 0, { hex: "#6CC7F2", sx: .055, sy: .055, sz: .08, a: cri * (1 - u ** 3), sh: false }); } } pal(n, [...teinter(q.look.pal, q.teint, q.tk).slice(0, 2), WHITE, WHITE, WHITE, rgb(q.f ? "#FFC4D8" : "#A9D8F5"), rgb("#FFF6E8"), WHITE]); gl.draw("baby", n, false); } } }
    if (a.ch || a.sup === "Fsoi") mienne(a); if (a.gl != null) thing("drapT", a.tx, a.ty, z + a.bedZ - .12, a.h, { sx: 1, sy: 1.4, sz: 1 });
    // La bassine où trempe la bande, à la droite de qui plâtre.
    if (a.geste === "platre" || a.bs > 0) { a.bs = clamp((a.bs || 0) + (a.geste === "platre" ? 4 : -4) * dt, 0, 1); if (a.geste === "platre") a.bq = [a.tx + a.lx - sin(a.th) * 4.4 + cos(a.th) * .6, a.ty + a.ly + cos(a.th) * 4.4 + sin(a.th) * .6]; if (a.bs > 0) thing("bassine", ...a.bq, z, 0, { a: a.bs }); }
    if (a.roue) { const q = a.roue, z = floorZ(q.x, q.y), o = row(q.al, 1, z, q.x, q.y); if (o >= 0) { writeRigid(R, o, q.x, q.y, z, q.h, 1, 1, 1, rig.wheelchair.length); turnBone(R, o, 1, rig.wheelchair[1], -q.wd / 2.9); gl.draw("wheelchair", o); } }
    if (a.charge) { const q = a.charge, k = a.look.scale, d = 2.7 * k, X = a.x + cos(a.h) * d, Y = a.y + sin(a.h) * d, Z = z + 6.1 * k; if (q.m === "plateau") PLATEAU(X, Y, q.bas ? Z - .6 : Z + .3, a.h, a.al); else thing(q.m, X, Y, Z, a.h + (q.m === "linge" ? PI / 2 : 0), { ...q.o, a: a.al }); }
    if (a.kart) { const q = a.kart; thing("crash", q.x, q.y, floorZ(q.x, q.y), q.h + PI / 2, { a: q.al }); }
    if (a.mop && !a.mop.hide) { const m = a.mop; thing("mopbucket", m.x, m.y, floorZ(m.x, m.y), (m.h ?? a.h) + PI); const q = row(1, 1, FL, m.x, m.y); if (q >= 0) { writeStick(R, q, m.f, m.top, a.h + PI / 2 + (m.wy || 0)); gl.draw("mopstick", q); } }
  };
  // Le fauteuil de quelqu'un : sous lui quand il roule, garé quand il est au lit.
  const mienne = (a) => {
    const dessus = a.sup === "Fsoi" && !a.pas && a.sitting, q = (a.ch ??= { x: a.x, y: a.y, h: a.h, al: a.al, wd: 0 }), P = a.park;
    if (dessus) { q.wd += a.moved; q.x = a.x - cos(a.h) * .6; q.y = a.y - sin(a.h) * .6; q.h = a.h; q.al = a.al; }
    else if (!P) { if (!a.pas) q.al = max(0, q.al - 2 * dt); } else if (hyp(P[0] - q.x, P[1] - q.y) > 1.5) { if ((q.al -= 3 * dt) <= 0) { q.al = 0; q.x = P[0]; q.y = P[1]; q.h = P[2]; } } else q.al = min(a.al, q.al + 3 * dt);
    if (q.al < .02) return; const z = floorZ(q.x, q.y), o = row(q.al, 1, z, q.x, q.y); if (o < 0) return; writeRigid(R, o, q.x, q.y, z, q.h, 1, 1, 1, rig.wheelchair.length); turnBone(R, o, 1, rig.wheelchair[1], -q.wd / 2.9); gl.draw("wheelchair", o);
  };
  // Les roulettes s'alignent sur leur chemin, chacune le sien quand le brancard tourne ; la poche de perfusion balance à chaque à-coup.
  const roulettes = (R, o, pv, C) => {
    const ux = cos(C.h), uy = sin(C.h), q = (C.rl ??= { a: [0, 0, 0, 0], x: C.x, y: C.y, h: C.h, vx: 0, vy: 0, p: 0, r: 0, dp: 0, dr: 0 }), d = max(dt, 1e-3), vx = (C.x - q.x) / d, vy = (C.y - q.y) / d, w = wrap(C.h - q.h) / d; if (dt) {
      for (let i = 0; i < 4; i++) { const [X, Y] = pv[2 + i], rx = ux * Y + uy * X, ry = uy * Y - ux * X, a = vx - w * ry, b = vy + w * rx, v = hyp(a, b); if (v > 1.2) q.a[i] = wrap(q.a[i] + wrap(Math.atan2(b, a) - C.h - q.a[i]) * min(1, .55 * v * dt)); }
      const ax = clamp((vx - q.vx) / d, -90, 90), ay = clamp((vy - q.vy) / d, -90, 90), n = max(1, Math.ceil(dt / .017)), e = dt / n; for (let i = 0; i < n; i++) { q.dp += (-52 * q.p - 2 * q.dp + (ax * ux + ay * uy) * .16) * e; q.dr += (-52 * q.r - 2 * q.dr + (ax * uy - ay * ux) * .16) * e; q.p = clamp(q.p + q.dp * e, -.45, .45); q.r = clamp(q.r + q.dr * e, -.45, .45); }
      q.x = C.x; q.y = C.y; q.h = C.h; q.vx = vx; q.vy = vy; }
    for (let i = 0; i < 4; i++) turnBone(R, o, 2 + i, pv[2 + i], 0, 0, q.a[i]); turnBone(R, o, 6, pv[6], q.p, q.r);
  };
  // La potence du brancard passe derrière la tête de lit, du côté du mur vu de nous : la poche ne cache plus le visage. Elle change de côté quand le brancard tourne.
  const potence = (C, o, model, z) => { const c = cos(C.h), n = sin(C.h), dst = c * .5 < n * .5 ? 1 : 0; C.pot = (C.pot ?? dst) + clamp(dst - (C.pot ?? dst), -2 * dt, 2 * dt); const q = row(C.al, 1, z, C.x, C.y); if (q < 0) return; R.copyWithin(q, o, o + 12 * rig[model].length); const e = -4 * ease(C.pot), i = q + 72, ux = cos(C.h - PI / 2), uy = sin(C.h - PI / 2); let dx = ux * e, dy = uy * e;
    // À quai, la poche s'accroche au pied à perfusion de la place.
    const P = C.c.mv ? null : perfs.get(C.c.at); if (P) C.pied = P; C.pf = clamp((C.pf || 0) + (P && C.v < .5 ? 1.6 : -1.6) * dt, 0, 1); if (C.pf > 0) { const f = ease(C.pf), X = C.x - ux * 2 - c * 5.5 + dx, Y = C.y - uy * 2 - n * 5.5 + dy; dx += (C.pied[0] - X) * f; dy += (C.pied[1] - Y) * f; const o = { hex: "#D5DEE8", a: C.al * f }; thing("slab", ...C.pied, FL, 0, { ...o, sx: .05, sy: .05, sz: 1.1 }); for (const h of [0, PI / 2]) thing("slab", ...C.pied, FL + .1, h + .5, { ...o, sx: .3, sy: .06, sz: .05 }); }
    R[i + 3] += dx; R[i + 7] += dy; gl.draw("ivArm", q); };
  // Le brancard des secours, levé ou replié : le châssis monte ou descend sous le cadre, le ciseau s'ouvre d'autant, les roues touchent toujours leur appui.
  const pietement = (C, o) => { const c = 2 * C.pli - C.dz * (1 - C.pli); for (const i of [2, 3, 4, 5]) R[o + i * 12 + 11] += c + .8 * C.pli; R[o + 119] += c; for (const [i, s] of [[7, 1], [8, -1]]) { R[o + i * 12 + 9] += s * c / 11; R[o + i * 12 + 11] += 5 * c / 11; } };
  /** Les barrières : baissées le temps qu'on monte, qu'on descende ou qu'on soit glissé par là. */
  const barrieres = (C, o, nb) => { if (!C.bl) return; const b = (C.ba ??= [0, 0]); for (const i of [0, 1]) { b[i] = clamp(b[i] + (t < C.bl[i] ? 4 : -2.2) * dt, 0, 1); if (b[i]) { const q = o + (nb - 2 + i) * 12, e = ease(b[i]), s = (i ? .35 : -.35) * e; R[q + 3] += R[q] * s; R[q + 7] += R[q + 4] * s; R[q + 11] -= 2.75 * e; } } };
  const cartOf = (C, c) => {
    if (!vis(C.x, C.y, 22) || C.al <= .02) return; const model = c.wheel ? "wheelchair" : c.pro ? "stretcherPro" : "stretcher", z = floorZ(C.x, C.y) + (C.dz || 0), o = row(C.al, 1, floorZ(C.x, C.y), C.x, C.y); if (o < 0 || (C.dedans && (C.av || C.rentre).open < .02)) return; if (C.dedans) R[o + 227] = 2; writeRigid(R, o, C.x, C.y, z, C.h, 1, 1, 1, rig[model].length); if (C.dz || C.pli) pietement(C, o); if (!c.wheel) barrieres(C, o, rig[model].length);
    if (c.wheel) turnBone(R, o, 1, rig.wheelchair[1], -C.wd / 2.9); else { const r = C.rider, b = r ? r.dos ?? .5 : .28; C.bk = (C.bk ?? b) + (b - (C.bk ?? b)) * min(1, 3 * dt); turnBone(R, o, 1, rig[model][1], C.bk * .62); roulettes(R, o, rig[model], C); if (r?.drip) potence(C, o, model, z); if (!r && dirty.has(c)) gl.draw("sheetlump", o, false); } gl.draw(model, o);
  };
  /** L'intérieur : éclairé dès qu'on ouvre, de jour comme de nuit. Portes fermées, on ne le dessine pas. Il penche avec la caisse. */
  const cellule = (v, jeu) => { const o = gl.row(v.al ?? 1, 1, 0); if (o < 0) return; R[o + 227] = 2; writeRigid(R, o, v.x, v.y, 0, v.h, 1, 1, 1, 2); for (const i of [0, 1]) { if (v.tg || v.rl) turnBone(R, o, i, [0, 0, 4], v.tg, v.rl); R[o + i * 12 + 11] += jeu; } R[o + 15] -= cos(v.h) * v.rail; R[o + 19] -= sin(v.h) * v.rail; gl.draw("cellule", o, false); };
  // Un véhicule (conduite.js) : les roues avant braquées, toutes tournent de ce qu'il a roulé, la caisse penche sur ses ressorts. Puis ses feux, par-dessus ceux du
  // modèle : [x, y, z, largeur, hauteur], le côté gauche ; s : les stops, c : les clignotants, r : le recul. Une ambulance les porte où son modèle a ses feux.
  const FEUX = { car: { s: [6.6, -19.9, 7.4, 2.6, 1.1], c: [[8.35, -19.5, 7.4, .9, 1.1], [7.95, 19.75, 6.1, 1.3, .7]], r: [4.7, -19.9, 7.4, .9, 1] }, bus: { s: [8, -39.45, 10.5, 3.3, 3.1], c: [[8, -39.45, 13.4, 3.3, 1.6], [10, 39.35, 8.6, 1.5, 1.5]], r: [8, -39.45, 7.8, 3.3, 1.2] } }, feuxDe = (v, r) => (FEUX[v.model] ??= ((x, y) => ({ s: [x, y, 11.3, 1.1, 2.2], c: [[x, y, 9.2, 1.1, 1.4], [x - .4, 30, 5.4, 1.6, .8]], r: [x - 1.4, y, 9.2, .9, 1.2] }))(r[7] ? -r[7][0] - .65 : 9.7, r[7] ? -29.95 : -29.75));
  const lampe = (v, o, [x, y, z, w, h], s, c, force) => { const q = gl.row(v.al ?? 1, 0, 0); if (q < 0) return; const d = y > 0 ? .06 : .05, X = x * s, Z = z - h / 2; for (let i = 0; i < 12; i += 4) { const a = R[o + i], b = R[o + i + 1], e = R[o + i + 2]; R[q + i] = a * w / 10; R[q + i + 1] = b * d; R[q + i + 2] = e * h / 10; R[q + i + 3] = a * X + b * y + e * Z + R[o + i + 3]; } pal(q, [c, c, c, c, c, c, c, c]); R[q + 228] = force; gl.draw("glow", q, false); }, STOP = rgb("#FF3B2F"), AMBRE = rgb("#FFA51F"), CLAIR = rgb("#FFFFFF");
  const vehicle = (v) => {
    if (!vis(v.x, v.y, 60)) return; const r = rig[v.model], o = gl.row(v.al ?? 1, 1, 0), n = max(3, r.length); if (o < 0) return; writeRigid(R, o, v.x, v.y, 0, v.h, 1, 1, 1, 8); if (v.br) braquer(R, o, 1, r[1], v.br); for (const i of [1, 2]) turnBone(R, o, i, r[i], -v.wd / r[i][2]);
    const jeu = v.vel > 4 ? .04 * sin(t * 23) : v.model === "car" ? 0 : .02 * sin(t * 31); for (let i = 0; i < n; i++) if (i !== 1 && i !== 2) { if (v.tg || v.rl) turnBone(R, o, i, [0, 0, 4], v.tg, v.rl); R[o + i * 12 + 11] += jeu; }
    if (v.br != null) { const F = feuxDe(v, r), k = (v.model === "car" || v.model === "bus" || v.avance), bat = v.cli && (t * 1.45 + (v.id || 0) * .37) % 1 < .55; if (k) for (const s of [1, -1]) { lampe(v, o, F.s, s, STOP, v.frein ? 1.3 : .12 + .3 * min(1, night * 2)); if (bat && (v.cli === 2 || v.cli === -s)) for (const c of F.c) lampe(v, o, c, s, AMBRE, 1.2); if (v.rec) lampe(v, o, F.r, s, CLAIR, 1.1); } }
    if (r[3]) { const f = (k) => (v.siren && (v.vel > 2 || v.gyro) ? ((t * 2.6 + k) % 1 < .5 ? 1.25 : .15) : .3); turnBone(R, o, 3, r[3], 0, 0, v.po); turnBone(R, o, 4, r[4], 0, 0, -v.pe); if (v.cab) turnBone(R, o, 7, r[7], 0, 0, -1.15 * v.cab); if (v.open > .01) cellule(v, jeu); R[o + 233] = f(0); R[o + 234] = f(.5); } if (v.col) solid(o, v.col); gl.draw(v.model, o);
  };
  const door = (d) => {
    const ax = d.ax === "x"; let near = 0; for (const a of mobiles) { const p = ax ? a.y - d.y : a.x - d.x, q = abs(ax ? a.x - d.x : a.y - d.y); if (q > d.w / 2 + 1 || abs(p) > 11) continue; if (abs(p) < 4 || abs(ax ? sin(a.h) : cos(a.h)) > .75) { near = 1; break; } } if (!near) for (const C of carts.values()) if ((ax ? abs(C.x - d.x) < d.w / 2 + 2 && abs(C.y - d.y) < 13 && (C.y < d.y + 8 || abs(sin(C.h)) > .8) : abs(C.y - d.y) < 9 && abs(C.x - d.x) < 22) && (C.v > .5 || abs(ax ? C.y - d.y : C.x - d.x) < 11)) { near = 1; break; } d.o += clamp(near - d.o, -1.7 * dt, 3.4 * dt); if (!vis(d.x, d.y)) return;
    const two = d.w > 13, w = d.w / (two ? 2 : 1), e = ease(d.o); for (const s of two ? [-1, 1] : [1]) { const m0 = ax ? d.x : d.y, c0 = m0 + (two ? s * (w / 2 + e * w * .93) : e * w * .93), u0 = max(c0 - w * .4925, d.a), u1 = min(c0 + w * .4925, d.b), c = (u0 + u1) / 2 - m0; if (u1 - u0 > .05) thing(d.glass ? "glasspane" : "slab", d.x + (ax ? c : 0), d.y + (ax ? 0 : c), FL, ax ? PI / 2 : 0, { hex: d.glass ? "#BFEAF5" : "#FFD9A0", sx: (u1 - u0) / 10, sy: .07, sz: .6, sh: false }); }      // le battant rentre dans son mur, il n'en ressort pas
  };
  // Les scopes montrent les vraies constantes du patient ; les postes, leur travail ; une machine en panne clignote.
  const screens = () => {
    for (const q of mons) {
      const p = q.who, F = p?.fl || {}; if (!p || !(p.bed === q || (p.cart && !p.moving)) || !(p.old || F.bilan || F.rea || p.st === "bloc" || q.kind === "reveil" || p.cardiac) || !vis(q.mon[0], q.mon[1])) continue;
      if (!p.vit) { let k = 0; p.vit = vitals(p.info, () => h1(p.info.seed + k++)); } if (p.stable) p.vit.tx.stable = true; if (F.soin) p.vit.tx.pain = true; live(p.vit, dt * .4); const ar = p.acts?.kind === "arret" ? p.acts : null, flat = (p.cardiac && !(ar && now - ar.t1 > ar.dur * .85)) || (p.info.motif === 15 && !p.stable && !p.old), hr = flat ? 0 : Math.round(p.vit.hr + 1.5 * sin(t * .3 + p.id));
      gl.screen(q.mon[0] + (q.mod.v ? .8 : 0), q.mon[1] + (q.mod.v ? 0 : .8), FL + 12, q.mod.v ? -4.8 : 4.8, 3.6, 1, t, hr / 60, hr, flat ? 71 : Math.round(min(100, p.vit.spo2 + .4 * sin(t * .17 + p.id))));
    }
    for (const [i, d] of desks.entries()) if (vis(d.x, d.y)) { if (S.down[d.mod.id] > now || S.down.info > now) { if (gl.hall > .1 || t % 1.2 < .8) thing("glow", d.x, d.y, d.z + .6, d.v ? E : S_, { hex: "#EF4444", sx: .12, sy: .02, sz: .12, sh: false, ink: 0 }); } else gl.screen(d.x, d.y, d.z, d.v ? -4.4 : 4.4, 2.6, d.im ? 3 : 2, t, d.im?.busy ? 1 : 0, 0, i * 3.7); }
  };
  // Ce que les gens de la maison posent et portent.
  const PLATEAU = (x, y, z, h, a) => { thing("slab", x, y, z, h, { hex: "#F0A35E", sx: .24, sy: .34, sz: .025, a }); thing("dot", x + .3, y - .7, z + .5, 0, { hex: "#FFFFFF", sx: .32, sy: .32, sz: .2, a }); thing("dot", x - .2, y + .8, z + .45, 0, { hex: "#7CC68D", sx: .22, sy: .22, sz: .2, a }); };
  const maison = () => { for (const q of choses) if ((q.o?.a ?? 1) > .02 && vis(q.x, q.y, 12)) thing(q.m, q.x, q.y, q.z ?? floorZ(q.x, q.y), q.h || 0, q.o); };
  const machines = () => {
    for (const q of H.places) {
      if (!vis(q.bed?.[0] ?? q.sit[0], q.bed?.[1] ?? q.sit[1])) continue; const st = (mach[q.id] ??= { g: 0, y: 0, x: q.bed?.[0] }), dn = S.down[q.mod.id] > now, on = !!q.busy;
      if (q.tube != null) { const cy = q.bed[1]; st.x += (scanX(q) - st.x) * min(1, 8 * dt); st.g += dt * (dn ? 0 : on ? 9 : .6); thing("slab", st.x, cy, FL + 5.4, PI / 2, { hex: "#F7FAFC", sx: 2, sy: .46, sz: .2 }); if (q.kind === "scan" && on) { const o = row(1, 1, FL, q.bed[0], cy); if (o >= 0) { writeRigid(R, o, (foule.meuble(q.mod, "ct")?.[0] ?? q.mod.x + 2.4) + 3.5, cy, FL + 9.8, PI / 2); turnBone(R, o, 0, [0, 0, 0], st.g); R[o + 228] = dn ? .05 : on ? 1 : .25; gl.draw("gantry", o, false); } } }
      if (q.kind === "radio") { st.y += ((on ? 3.5 * sin(t * .6) : -2) - st.y) * min(1, 2 * dt); const o = thing("tubehead", q.bed[0], q.bed[1] + st.y, FL + 17, PI / 2); if (o >= 0) R[o + 228] = on && t % 3.2 < .22 ? 1.6 : on ? .7 : .3; }
      const p = q.who, a = p?.baby != null && folk.get(p.id); if (a) { const o = row(1, 1, FL, a.x, a.y); if (o < 0) return; if (now - p.baby < 30) writeRigid(R, o, a.x + (q.mod.v ? -3.4 : .4), a.y + (q.mod.v ? .4 : -3.4), FL + (a.bedZ || 5) + 4.4 + .06 * sin(t * 1.9), q.mod.v ? PI / 2 - .2 : .2, 1, 1, 1, 2); else writeRigid(R, o, q.bed[0] + (q.mod.v ? -5.4 : 9.6), q.bed[1] + (q.mod.v ? 9.6 : -5.4), FL + 6, q.mod.cap(N), 1, 1, 1, 2); pal(o, [a.look.pal[0], a.look.pal[1], WHITE, WHITE, WHITE, rgb(p.info.seed % 2 < 1 ? "#FFC4D8" : "#A9D8F5"), rgb("#FFF6E8"), WHITE]); gl.draw("baby", o, false); }
    }
  };
  const MUD = { café: "#A9794A", eau: "#A8D8EE", boue: "#9C8468" };
  const floors = () => {
    for (const s of S.spills) {
      if (!vis(s.x, s.y)) continue; const T = s.T, on = T?.state === "doing", f = s.done ? 1 : on ? clamp((now - T.t1) / T.dur, 0, 1) : 0, j = Math.floor(s.seed) % 3, flat = { sz: 1, sh: false, ink: 0 }, k = s.r / 10 * (1 - .96 * ease(min(1, f * 1.08))) * min(1, (now - s.t0) * 4); s.k = (s.k ?? k) + (k - (s.k ?? k)) * min(1, 5 * dt);
      if (f < 1 && s.k > .02) thing("puddle" + j, s.x, s.y, FL + .02, s.seed, { hex: MUD[s.what], sx: s.k * 1.15, sy: s.k * .85, ...flat }); const e = s.done ? 1 - (now - s.done) / 8 : 1; if (f > .08 && e > .03) thing("puddle" + ((j + 1) % 3), s.x, s.y, FL + .012, 1 + s.seed, { hex: "#E4F5FB", a: .5 * e * min(1, f * 3), sx: s.r / 10 * 1.35, sy: s.r / 10, ...flat }); if (on || s.done) thing("wetsign", s.x - s.r - 2.6, s.y - 2, FL, .7);
    }
  };
  const nature = () => {
    const { chutes } = gl.ville;
    for (const [i, q] of H.plants.entries()) if (vis(q.x, q.y)) { const o = thing("plant", q.x, q.y, FL, i, { nb: 2 }); if (o >= 0) turnBone(R, o, 1, rig.plant[1], .03 * sin(t * .9 + i), .03 * sin(t * .7 + i * 2)); }
    for (let i = 0; i < 18 && chutes.length; i++) { const c = chutes[i * 7 % chutes.length], u = (t * .09 + i * .377) % 1, x = c[0] + 9 * sin(i * 2.4) + 14 * u, y = c[1] + 9 * sin(i * 3.9) + 4 * sin(t + i); if (vis(x, y)) thing("dot", x, y, max(.2, 24 * (1 - u)), t + i, { hex: c[2], sx: .09, sy: .05, sz: .03, sh: false, ink: 0 }); }
    const P = H.byId.pedia, T_ = P && foule.meuble(P, "toys"), o = T_ ? thing("balloon", T_[0] + (P.v ? 2.6 : -1.6), T_[1] + (P.v ? -1.6 : 2.6), FL, 1, { nb: 2, hex: "#F4796B" }) : -1; if (o >= 0) turnBone(R, o, 1, rig.balloon[1], .12 * sin(t * .9), .1 * sin(t * .7 + 1));
  };

  /* ---------- La lumière du soir, et ce qui change avec la garde ---------- */
  const JAUNE = [.62, .44, .17];
  const lumiere = () => {
    const k = clamp(night * 1.5, 0, 1), { X1, Y1 } = H;
    dehors.eclairer(k);
    // Chaque lampe a son halo, dans l'air ; il ne passe pas devant l'hôpital.
    if (k > .02) for (const [x, y, h, crosse] of VILLE.lampes) if (vis(x, y, 40)) crosse ? gl.halo(x + cos(h) * 7, y + sin(h) * 7, VILLE.haut(x, y) + 31.6, 13, [.30 * k, .22 * k, .10 * k]) : gl.halo(x, y, VILLE.haut(x, y) + 19.4, 10, [.34 * k, .25 * k, .12 * k]);
    if (k < .02) return; for (const d of H.doors) if (d.x === 0) gl.pool(-6, d.y, 1.35, 26, 17, 0, [.5 * k, .42 * k, .26 * k]);
    for (const v of vehs) if (v.open > .05) gl.pool(v.x, v.y + 40, .13, 13, 15, 0, [.5 * k * v.open, .45 * k * v.open, .32 * k * v.open]);      // la cellule éclaire le sol devant elle
    for (const v of [...dehors.autos, ...vehs]) { const ux = cos(v.h), uy = sin(v.h); if (v.model === "car" || v.vel > 1) gl.pool(v.x + ux * 48, v.y + uy * 48, .12, 32, 15, v.h, [.6 * k, .56 * k, .42 * k], 1); const f = (v.frein ? .62 : .3) * k; gl.pool(v.x - ux * 24, v.y - uy * 24, .12, 9, 10, 0, [f, .08 * f, .08 * f]); }
  };
  // Les veilleuses de secours : une lueur fixe au pied d'une porte sur deux, et son témoin vert au-dessus.
  const veilleuses = () => {
    const k = clamp(gl.hall / .46, 0, 1); if (k < .02) return;
    for (const m of H.mods) { const [x, y] = m.glo(m.m.door, 47.2), [gx, gy] = m.glo(m.m.door + 7.6, 48.1), [px, py] = m.glo(m.m.door, 53.2); if (!vis(x, y, 30)) continue; thing("glow", gx, gy, FL + 4.6, m.cap(S_), { hex: "#3EE08A", sx: .22, sy: .04, sz: .14, sh: false, ink: 0, a: k }); if ((m.row + m.k) % 2 === 0 || m.id === "hall") gl.pool(px, py, FL + .06, m.v ? 11 : 17, m.v ? 17 : 11, 0, [.30 * k, .25 * k, .13 * k]); }
  };
  const gyro = () => { for (const v of vehs) if (v.siren && (v.vel > 2 || v.gyro)) for (const s of [0, 1]) if ((t * 2.6 + s * .5) % 1 < .5) gl.pool(v.x + (s ? 12 : -12) * sin(v.h), v.y - (s ? 12 : -12) * cos(v.h), .14, 26, 26, 0, [.04, .16, .42].map((q) => q * (.45 + .55 * min(1, night * 1.5)))); };
  const situation = () => {
    const { X1, Y1 } = H, P = (n, x, y, h, o) => (vis(x, y, 14) ? thing(n, x, y, floorZ(x, y), h, o) : -1), m = H.byId;
    if (decor === "verglas") {
      for (const [i, [x, y]] of VILLE.bonhommes.entries()) P("snowman", x, y, PI * (.75 + .1 * (i % 2)), { hex: ["#EF4444", "#22A6C7", "#F2B632"][i % 3], sx: i ? 1 : 1.25 });
      for (const a of dehors.passants) { const u = (t * .45 + a.seed) % 1, b = a.body; if (u < .5 && !a.off && b.hx != null) thing("dot", b.hx + cos(a.h) * (3 + 6 * u), b.hy + sin(a.h) * (3 + 6 * u), b.hz + 1 + 4 * u, 0, { hex: "#FFFFFF", sx: .1 + .35 * u, a: .5 * (1 - 2 * u), sh: false, ink: 0 }); }
    }
    rares.dessiner(); if (decor === "canicule" || rares.est("canicule")) for (const [x, y, h] of [m.geria, m.poste, m.med, m.chir, m.pause].filter(Boolean).slice(0, 3).map((z) => { const c = foule.pan(z, z.w); return c && [c[0], c[1], z.cap(N) - .5]; }).filter(Boolean)) { const o = P("fan", x, y, h + .5 * sin(t * .5 + x), { nb: 3 }); if (o >= 0) turnBone(R, o, 2, rig.fan[2], 0, t * 17); }
    if (decor === "naissances" && m.mater) for (const [i, c] of ["#FFB3D1", "#A9D8F5", "#FFE08A"].entries()) { const c0 = foule.pan(m.mater, m.mater.w), o = P("balloon", ...m.mater.glo((c0 ? m.mater.loc(...c0)[0] : m.mater.w - 4) + 2 - i * 1.7, 41.4 - (i % 2) * 1.4), i, { nb: 2, hex: c, sx: 1 + .08 * i }); if (o >= 0) turnBone(R, o, 1, rig.balloon[1], .1 * sin(t * .9 + i * 2), .14 * (i - 1) + .08 * sin(t * .7 + i)); }
    if (S.down.asc > now && m.logis) P("cone", ...m.logis.glo(m.logis.m.door, 49), 0); for (const k in S.down) if (S.down[k] > now && m[k]) for (const s of [-1, 1]) P("cone", ...m[k].glo(m[k].m.door + s * 5.5, 49), 0);
  };

  // Là où la rangée du dessous est ouverte, le couloir ne reçoit pas l'ombre d'un mur.
  const gaps = (m) => { const g = []; if (m.v) for (const l of H.plan.rangs) if (l.x === m.x + 72 && l.y + 72 > m.y && l.y + 46 < m.y + m.w && g.length < 4) g.push(l.y + 44.5 - m.y, l.y + 73.5 - m.y);      // en face, un couloir débouche : pas de mur, pas d'ombre
    if (!m.v) for (const q of [H.byId.hall]) if (q.k === m.k && q.row === m.row + 1) { const [a, b] = [q.x + q.m.door - 8.5, q.x + q.m.door + 8.5]; if (b > m.x && a < m.x + m.w && g.length < 4) g.push(a - m.x - 1.5, b - m.x + 1.5); } while (g.length < 4) g.push(0); return g; };
  /* ---------- Les figurants, les scènes (foule.js) ---------- */
  const foule = createFoule({
    get S() { return S; }, get H() { return H; }, get t() { return t; }, get tr() { return tr; }, get dt() { return dt; }, get all() { return all; }, get folk() { return folk; }, get extra() { return extra; }, get carts() { return carts; }, get decor() { return decor; }, get ville() { return VILLE; }, get etroit() { return innerWidth < 760 || innerHeight < 520; },
    actor, chariot, place, bord, contour: (a, P) => contourner(P, arretes(a)), assis: (a, ...q) => assis(a, ...q), passe: (a, ...q) => passe(a, ...q), faceTo, say, murmure: (a, l, s, k) => murmure(a, l, s, k), voisin: (a) => voisin(a), tenir: (...q) => tenir(...q), soir: () => soir(), visible: (a) => a.x != null && drop > 1.4 && vis(a.x, a.y, -6), libre: (a) => !(a.bubble?.until > tr),
  });
  const rares = createRares({ get S() { return S; }, get H() { return H; }, get now() { return now; }, get t() { return t; }, get foule() { return foule; }, thing, vis: (x, y, m) => vis(x, y, m) });
  const helico = createHelico({ get S() { return S; }, get H() { return H; }, get now() { return now; }, get t() { return t; }, get dt() { return dt; }, get night() { return clamp(night * 1.5, 0, 1); }, get ville() { return VILLE; }, get carts() { return carts; }, get folk() { return folk; }, R, rig, gl, thing, turnBone, writeRigid, chariot, equipe: (C, c) => crewOf(C, c), patient: (p, a) => patient(p, a), naitre: (p) => actor(p.id, lookOf(p.info.seed, { age: p.info.age, f: p.info.f, vie: true, nuit: soir(), decor, motif: p.info.motif }), h1(p.info.seed), { p, f: p.info.f, nom: p.nom, al: 0 }) });
  /* ---------- Une garde, puis une autre ---------- */
  /** Montre une garde. drop : les salles descendent se poser une à une. */
  const load = (sim, { fresh = true } = {}) => {
    moitie = false; garde_ = 0; refait = true; S = sim; H = S.H; poserBati(H, (VILLE = villeDe(H)).sol); folk = new Map(); visages.clear(); sortes.clear(); now = S.now; decor = S.garde.scenario; gl.snow = decor === "verglas" ? 1 : 0; carts = new Map(); extra = []; vehs = []; demandes = []; called = new Set(); all = []; doors = H.doors; dims = new Map(); mons = H.places.filter((q) => q.mon); chambres = new Set(H.places.filter((q) => q.ward).map((q) => q.mod)); quais.clear(); perfs.clear(); for (const q of H.places) if (q.perf && q.cart) perfs.set(q.cart, q.perf);
    // À quai : entre le brancard et le lit, plus d'écart que celui des barrières.
    for (const q of H.places) if (q.side && q.bed) { const [x, y] = endOf(q.side), ux = cos(q.h), uy = sin(q.h), l = (q.bed[0] - x) * uy - (q.bed[1] - y) * ux, m = 3.5 + (q.tube != null ? 2.6 : { radio: 3, bloc: 2.8 }[q.kind] || (q.fixed ? 4.6 : 3.5)), k = Math.sign(l) * max(0, abs(l) - m); quais.set(q.side, [uy * k, -ux * k, q.h]); if (q.fixed && q.ward) quais.set(q.pat, q.mod.v ? [-.8, 1.8, E] : [1.8, -.8, S_]); } desks = []; for (const k in mach) delete mach[k]; now = S.now; ready = false;
    for (const m of H.mods) for (const q of m.m.props) if (q.t === "screen" && q.a[3] === "S") desks.push({ x: m.glo(q.a[0], q.a[1] + .42)[0], y: m.glo(q.a[0], q.a[1] + .42)[1], v: m.v, z: FL + q.a[2] * 10 + 1.65, mod: m, im: H.places.find((z) => z.mod === m && z.tube != null) });
    dehors = createDehors(VILLE, VILLE.heliport ? S.garde.evs.filter((e) => !e.helico) : S.garde.evs, { gl, R, rig, actor, place, lookOf: passantDe, thing, assis, vis: (x, y, m) => vis(x, y, m), os: turnBone, rigide: writeRigid, pal, solid, rgb, decor }); H.couloirs = meubler(H, S.garde.niveau === "guide" ? 0 : clamp(((AFFLUENCES[S.garde.affluence]?.k ?? 1) - .7) / .8, 0, 1)); cast(); for (const q of H.couloirs.meubles) choses.push({ ...q, z: FL, o: q.m === "cart" ? { hex: "#8FCFE3", ...q.o } : { nb: q.nb, ...q.o } }); foule.load(); rares.load(); helico.load(); drop = fresh ? 0 : 9; { const e = S.garde.evenement?.cle; gl.ville = enSaison(VILLE, EVENEMENTS[e]?.saison && !SAISON[decor] ? e : decor); gl.sec = decor === "canicule" || e === "canicule" ? 1 : 0; } gl.layout = [...H.mods.map((m) => ({ m: m.m.id + (m.v ? "V" : ""), x: m.x, y: m.y, z: 0, in: true, v: m.v, mod: m, px: m.x, rang: m.v ? max(0, m.y / 72) : m.row, gap: gaps(m) })), ...H.decor.map((q) => ({ m: q.m, x: q.x, y: q.y, z: 0, in: true, px: q.x, rang: Math.max(0, q.y / 72), gap: q.gap }))];
    // Le temps qu'il fait (meteo.js), d'accord avec la saison que la ville porte. Forcer la neige en été, dans un essai, amène l'hiver avec elle.
    { const T = tempsDe(S.garde.evenement?.cle === "canicule" ? { ...S.garde, scenario: "canicule" } : S.garde, gl.ville.saison); if (T === "neige" && gl.ville.saison !== "hiver") gl.ville = enSaison(VILLE, "froid"); gl.snow = T === "neige" ? 1 : 0; gl.pluie = T === "pluie" ? 1 : 0; gl.couvrir(H.rects); }
  };
  /** Les événements du moteur, tels qu'on les voit : à passer à createSim. */
  const on = (k, o) => {
    if (k === "done" && o.p) (o.p.fl ??= {})[o.kind] = 1; if (!S || !lively) return; foule.sur(k, o); const p = o?.pt ? o : o?.p, a = p && folk.get(p.id);
    if (k === "coupe" && a) murmure(a, ["Et moi ?", "Vous revenez ?", "Bon. J'attends ici."], 2.2, "bad"); if (k === "worse" && a && a.pose !== "lieOut" && p.info.motif !== 15 && !a.porte) murmure(a, PIRE, 3.4, "bad"); if (k === "baby" && a) say(a, p.info.seed % 2 < 1 ? "C'est une fille !" : "C'est un garçon !", 4, "good");
    if (k === "amb" && !helico.remise(p, o.C)) { const v = vehs.find((q) => !q.C && q.ev.i === p.info); if (v) { v.C = o.C; o.C.bay = v.bay; } }
    // Un transfert se demande un quart d'heure à l'avance : l'ambulance a le temps de venir à quai.
    if (k === "incident" && o.k === "transfert") { const ev = { t: S.now + (p.info.transf || 12) + 3, k: "amb", i: { ...p.info, adulte: null, grav: p.grav === 4 || o.pour === "rea" ? 4 : 2, seed: 1 }, transfert: true, pour: p }; dehors.arrive.set(ev, ev.t - 2.95); demandes.push(ev); }
    if (k === "transfert") { const v = vehs.find((q) => !q.C && (q.ev.pour === p || q.ev.i === o.i)); if (v) { v.C = o.C; o.C.bay = v.bay; } }
  };
  const soir = () => { const h = ((S.garde.start + now) / 60) % 24; return h >= 21 || h < 7; };
  /** Une image. d : les secondes écoulées ; view.vis(x, y, marge) dit ce qui est à l'écran, view.night l'obscurité, view.rate les minutes par seconde, view.reel les secondes du joueur, view.suite si une autre tranche de la même image suit. */
  // L'échelle de l'image, en pixels par unité : vue.js ne la reçoit pas, elle la mesure avec view.vis (la marge à partir de laquelle un point lointain se voit).
  let bordG = -1e9, bordD = 1e9, bordH = -1e9, bordB = 1e9; const echelle = () => { const W = gl.size[0]; if (!W || vis(1e6, -1e6, 0)) return ech; const m = (x, y = -x) => { let a = 0, b = 4e4; for (let i = 0; i < 24; i++) { const c = (a + b) / 2; if (vis(x, y, c)) b = c; else a = c; } return b; }, C = cos(PI / 6), D = 8e3, g = m(-D), k = W / (4 * D * C - g - m(D)); bordG = (g - 2 * D * C) * k; bordD = bordG + W; bordH = (m(-D, -D) - D - 6) * k; bordB = bordH + gl.size[1]; return k > .05 && k < 60 ? k : ech; };
  /* ---------- Les paroles et les bulles des tâches ----------
     Une parole ne couvre jamais une tâche (reperes.js) : elle monte jusqu'à trouver sa place ; sinon elle se tait. */
  const paroles = () => {
    monte.clear(); if (ech && all.some((a) => a.bubble && a.bubble.until > tr)) ech = echelle(); const L = all.filter((a) => a.bubble && a.bubble.until > tr && !a.off && a.body.hx != null); if (!L.length || !ech || !S) return; const k = ech, C = cos(PI / 6), at = (x, y, z) => [(x - y) * C * k, ((x + y) / 2 - z) * k], R0 = clamp(7 + 3 * k, 11, 19), T_ = new Map(), Q = [];
    for (const T of S.open) if (T.p) { const l = T_.get(T.p) || []; l.push(T); T_.set(T.p, l); }
    for (const T of S.open) { const a = T.p && folk.get(T.p.id), q = T.p ? a?.body.hx != null && [a.body.hx, a.body.hy, a.body.hz] : T.spill ? [T.spill.x, T.spill.y, FL + 3] : [...(T.place.bed || T.place.sit), FL + 11]; if (!q) continue; const l = T.p ? T_.get(T.p) : [T], r = R0 * (T.state === "doing" ? .7 : T.by ? .8 : 1), [x, y] = at(...q); const X = x + (l.indexOf(T) - (l.length - 1) / 2) * R0 * 1.9, Y = y - r * 1.6 - 6, G = bordG + 60, Dr = bordD - 60, Ht = bordH + 60, Ba = bordB - 110, u0 = min(max(X, bordG), Dr), u1 = max(min(X, bordD), G), v0 = min(max(Y, bordH), Ba), v1 = max(min(Y, bordB), Ht); /* hors de l'écran, la tâche se range au bord : on lui garde toute la bande où elle peut être */ Q.push([(u0 + u1) / 2, (v0 + v1) / 2, abs(u1 - u0) / 2 + r + 5, abs(v1 - v0) / 2 + r + 5]); }
    const px = clamp(8.5 + k * .8, 11.5, 14), h = px + 11; for (const a of L.sort((a, b) => a.bubble.t0 - b.bubble.t0)) { const [x, y] = at(a.body.hx, a.body.hy, a.body.hz), w = (a.bubble.text.length * px * .56 + 18) / 2, y0 = y - 6 - (T_.has(a.p) ? 2 + 3.1 * R0 : 0) - 9 - h / 2; const BORD = 66, g = min(x - w, bordD - BORD - 2 * w), e = max(x + w, bordG + BORD + 2 * w), X0 = (g + e) / 2, w0 = (e - g) / 2; /* au bord de l'écran, reperes.js la ramène vers l'intérieur : on compte toute la largeur où elle peut tomber */ let up = 0, bon = false; for (let i = 0; i < 9 && !bon; i++) { bon = true; for (const [X, Y, u, v] of Q) if (abs(X - X0) < u + w0 && abs(Y - y0 + up) < v + h / 2) { up = max(up, y0 - Y + v + h / 2 + 1); bon = false; } } if (!bon || up > 96) { a.bubble.until = tr; continue; } Q.push([X0, y0 - up, w0 + 3, h / 2 + 3]); if (up) monte.set(a, up / k); }
  };
  const monte = new Map(), hisse = (a) => { const m = monte.get(a); return m ? Object.create(a, { body: { value: { hx: a.body.hx, hy: a.body.hy, hz: a.body.hz + m } } }) : a; };
  /* Vu de loin, un pas fait moins d'un pixel : une image calcule où va chacun, la suivante le dessine. Entre les deux, l'écran garde le dernier dessin,
     et la caméra bouge à chaque image. De près, tout se fait à chaque image. */
  let moitie = false, garde_ = 0, refait = true;
  const frame = (d, view) => {
    if (moitie) { moitie = false; garde_ = d; tr += view.reel ?? d; vis = helico.voir(view.vis); return dessin(d, view.suite); }
    const d0 = d; d += garde_; garde_ = 0; if (drop > 1.4 && !saut && ready && !refait && ech && ech < .8 && all.length > 90 && d < .11) moitie = true;
    dt = d; t += d; tr += view.reel ?? d0; cadence = view.rate || .36; drop += d; vis = helico.voir(view.vis); saut = !ready || S.now - now > 3 * d * (view.rate || .36) + .05; now = saut ? S.now : min(S.now, max(now + d * cadence, S.now - .2 * cadence)); /* en accéléré, le moteur avance d'un coup et l'image par tranches : chacune prend sa part du chemin */ night = view.night; dirty = new Set(); for (const q of H.places) if (q.dirty && q.cartOf) dirty.add(q.cartOf);
    for (const ev of demandes.length ? [...S.garde.evs, ...demandes] : S.garde.evs) if (ev.k === "amb" && ev !== helico.ev && dehors.arrive.get(ev) - now < dehors.AVANT && ev.t > now - .1 && !called.has(ev)) { called.add(ev); rescue(ev); }
    // Dans l'ordre : ce qui roule, ceux qui poussent, ceux que l'on pousse, puis tous les autres.
    helico.pas();
    for (const v of vehs) debarquer(v);
    for (const c of S.carts) { let C = carts.get(c.id); if (!C && helico.ev && c.pro && c.rider?.info === helico.ev.i) c.helico = true; if (!C) { const v = vehs.find((q) => q.C === c && q.av && !q.pris); if (v) C = confier(v, c); } if (!C) carts.set(c.id, (C = chariot({ h: c.at.h, al: c.pro || c.wheel ? 0 : 1, L: c.wheel ? 1 : 7, R: c.wheel ? 3 : 3.4, pro: c.pro, wheel: c.wheel, wd: 0, jx: 0, jy: 0, c }))); if (c.wheel && C.x == null) { const q = folk.get("s" + c.pusher?.id)?.roue; if (q) { C.x = q.x; C.y = q.y; C.h = q.h; C.al = 1; C.wd = q.wd; } } C.bay ??= c.bay; if (c.pro && !C.bay && C.x == null && (c.at === H.west.amb || c.mv?.from === H.west.amb)) trottoir(C); /* plus de place pour son ambulance : il arrive du trottoir */ C.pusher = null; }
    for (const [id, C] of carts) { if (C.tenu) continue; const on_ = (!C.c.gone && S.carts.includes(C.c)) || traine(C); if (on_) { rolling(C.c, C); if (C.pro) crewOf(C, C.c); } else { if (C.av || C.rentre || (C.veh && !C.veh.fini)) { if (!C.av) C.dernier ??= C.rider; continue; } C.v = 0; C.rider = null; } C.fin = on_ ? 0 : (C.fin || 0) + d; if (on_ || !C.wheel || C.fin > 1.1) C.al = clamp(C.al + (on_ ? 3 : -3) * d, 0, 1); { const seul = C.pro && !C.c.mv && C.pousse?.[3] != null; C.eq = clamp((C.eq ?? 1) + (seul ? -1.5 : 2) * d, 0, 1); for (const a of C.crew || []) { a.al = C.al * C.eq; a.hide = !C.eq; } } if (!on_ && !C.al) carts.delete(id); }
    for (const s of S.staff) { let a = folk.get("s" + s.id); if (!a) folk.set("s" + s.id, (a = actor("s" + s.id, visage(s), h1(s.seed), { s, role: s.role, nom: s.nom, al: 1 }))); a.rate = view.rate; staffer(s, a); a.act.mal = s.off === "malaise" ? "vertige" : null; if (s.off === "malaise") a.add = ["cernes"]; if (s.off) a.doing = s.off === "malaise" ? "se repose après un malaise" : "a dû s'absenter"; a.al = clamp(a.al + (s.dehors ? -2.5 : 3) * d, 0, 1); }
    pars = []; for (const p of S.pts) { let a = folk.get(p.id); if (p.gone) continue; if (!a) folk.set(p.id, (a = actor(p.id, lookOf(p.info.seed, { age: p.info.age, f: p.info.f, vie: true, nuit: soir(), decor: p.old ? "" : decor, motif: p.info.motif }), h1(p.info.seed), { p, f: p.info.f, nom: p.nom, al: ready ? 0 : 1 }))); a.rate = view.rate; patient(p, a); a.visit = null; a.al = min(1, a.al + 2.5 * d); if ((p.info.age < 15 || p.info.adulte || p.info.porte) && !p.old && p.st !== "lit" && p.st !== "bloc") { pars.push(parent(p, a)); if (p.info.adulte?.qui === "parents") pars.push(second(p, a)); } }
    for (const v of vehs) aQuai(v); for (const [k, a] of folk) if (a.p?.gone && !a.embarque && (a.al -= 2.5 * d) <= 0) folk.delete(k); for (const a of extra) { if (!a.enScene) a.run(a); a.suite?.(); } rares.pas(); foule.pas(); for (const a of extra) { a.al = a.fin || a.efface ? max(0, a.al - 2.5 * d) : min(1, a.al + 2 * d); if (a.fin && !a.al) a.mort = true; } if (extra.some((a) => a.mort)) extra = extra.filter((a) => !a.mort); dehors.step(d, now, vehs, night); for (const c of dehors.autos) if (c.pause && !c.pose && c.voie.nom === "depose" && c.v < .5 && abs(c.s - c.pause.s) < 4) { c.pose = true; foule.descend([c.x, c.y]); } vehs = vehs.filter((v) => !v.dead);
    all = [...folk.values(), ...extra, ...pars, ...dehors.gens]; for (const C of carts.values()) if (C.crew) all.push(...C.crew); for (const v of vehs) { if (v.cond) all.push(v.cond); if (v.pt) { all.push(v.pt); if (v.pt.par) all.push(v.pt.par); } } all = all.filter((a) => a.tx != null && !a.hide); dense = montres > 55; montres = 0; mobiles = all.filter((a) => a.moved >= .02 && !a.lying); apart(all.filter((a) => a.r), [...carts.values(), ...S.spills.filter((s) => !s.done).map((s) => ({ sol: true, x: s.x, y: s.y, h: 0, L: 0, R: s.r }))]); k3_ = Math.exp(-3 * dt); k55 = Math.exp(-5.5 * dt); for (const a of all) settle(a); demeler(); for (const v of vehs) if (v.scene) { v.open = max(v.po / PORTE_O, v.pe / PORTE_E); if (v.av && !v.fini) { for (const a of v.av.crew) etager(v, a); if (v.cond) etager(v, v.cond); if (v.pt?.par) etager(v, v.pt.par); const q = v.pt || v.emb; if (q) q.cel = v.av.dedans; } }
    // La nuit, les chambres sont dans la pénombre ; on rallume quand un soignant y travaille.
    // Coupure de courant : tout l'intérieur baisse, couloirs compris ; restent les veilleuses, et les salles qui ont leur groupe de secours.
    const coupure = S.down.info > now && S.down.radio > now; gl.hall += ((coupure ? .46 : 0) - gl.hall) * min(1, 3 * d); if (gl.hall < .003) gl.hall = 0;
    const equipe = night > .3 ? all.filter((a) => a.s) : []; for (const m of H.mods) { const ward = night > .3 && chambres.has(m), work = ward && equipe.some((a) => { const [u, v] = m.loc(a.tx, a.ty); return v < 46 && v > 0 && u > 0 && u < m.w; }), noir = coupure && !/^(rea|dechoc|bloc|reveil)/.test(m.id), w = noir ? .55 : ward && !work ? .42 : S.down[m.id] > now ? .16 : 0, c = dims.get(m) || 0; dims.set(m, c + (w - c) * min(1, 3 * d)); }
    for (const q of gl.layout) if (q.px != null) { const u = clamp((drop - .02 * (q.px / 20 + q.rang * 5)) / .55, 0, 1); q.dim = q.mod ? dims.get(q.mod) : 0; q.z = u < 1 ? 90 * (1 - u) ** 3 : 0; q.hide = u <= 0; }
    if (moitie) gl.temps = t; else dessin(d, view.suite);
  };
  /* suite : une tranche d'une image accélérée, qu'une autre suit aussitôt. On fait avancer les corps ; ce qui ne fait que se dessiner attend la dernière. */
  let muet = false; const dessin = (d, suite = false) => { refait = false; muet = suite;
    if ((echT -= d) < 0 || !ech) { echT = .2; ech = echelle(); } gl.temps = t + garde_; ready = true; gl.begin(); if (drop > 1.4) { for (const a of all) person(a); for (const C of carts.values()) cartOf(C, C.c); for (const C of foule.ranges) cartOf(C, C.c); for (const q of doors) door(q); machines(); screens(); floors(); if (!muet) maison(); } helico.dessiner(); if (!muet) { for (const v of vehs) vehicle(v); for (const c of dehors.autos) vehicle(c); } dehors.dessiner(); if (!muet) { nature(); lumiere(); veilleuses(); gyro(); if (drop > 1.4) situation(); } paroles();
  };
  /** Le portrait d'un soignant : la scène vide, un fond à la couleur du métier, la caméra sur le visage. */
  const portrait = (s, px, py = px) => {
    const a = folk.get("s" + s.id); if (!a) return null; refait = true; const X = 700, Y = 700, keep = gl.layout, pr = gl.pr, sn = gl.snow, [vw, vh] = gl.size, body = newBody(), A = { ...a.look, seed: a.seed, cough: 0, hop: 0, gaze: 0 }; gl.layout = []; gl.pr = 1; gl.snow = 0; gl.begin();
    for (let i = 0; i < 60; i++) { body.blink = 9; animate(body, A, "idle", 1 / 60, 0, null); } const o = gl.row(1, 1, 0); pal(o, a.look.pal); writeBody(R, o, body, A, X, Y, 0, PI / 4); for (const m of dress(a.look, {})) gl.draw(m, o, false); gl.draw("mouth", o, false);
    const q = gl.row(1, 0, 0); writeRigid(R, q, X - 9, Y - 9, -20, PI / 4, 8, .1, 8); solid(q, { doc: "#CFE3F7", ide: "#BFEDE4", br: "#C9D8FB", ash: "#FFEDBE" }[s.role]); gl.draw("glow", q, false);
    const k = px / 11, z = 10.2 * a.look.scale; gl.render([px, py], { k, ox: px / 2, oy: py / 2 - (X - z) * k }, WHITE); const c = document.createElement("canvas"); c.width = px; c.height = py; c.getContext("2d").drawImage(gl.canvas, 0, 0); gl.layout = keep; gl.pr = pr; gl.snow = sn; gl.render([vw, vh], { k: 1, ox: 0, oy: 0 }, WHITE); return c;
  };
  return { load, on, frame, portrait, say, murmure, get tr() { return tr; }, set parole(f) { parole = f; }, get all() { return monte.size ? all.map(hisse) : all; }, actorOf: (q) => folk.get(q.staff ? "s" + q.id : q.id), get t() { return t; }, get lively() { return lively; }, set lively(v) { lively = v; }, get built() { return drop > 1.4; }, get carts() { return carts; }, get vehs() { return vehs; }, get dehors() { return dehors; }, get foule() { return foule; }, get helico() { return helico; } };
};
