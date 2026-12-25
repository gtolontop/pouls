// Le moteur du jeu : une simulation à événements, sans dessin et sans hasard. Même garde, mêmes ordres, même résultat, à la
// seconde près ; c'est ce qui permet de rejouer la garde du joueur, et de la confier à Pouls à partir de n'importe quelle minute.
//
// Le temps est en minutes depuis le début de la garde. Chaque patient suit un scénario (une fonction génératrice) qui ouvre des
// tâches ; une tâche attend qu'on lui envoie quelqu'un. Qui envoyer, et dans quel ordre : c'est tout le jeu.
import { CARE, DETAIL, SOIN_MED } from "../hero/data.js";
import { endOf } from "./hopital.js";
import { DEMANDES, AVIS } from "./textes.js";

// Les vitesses, en unités (10 cm) par minute de jeu. Le plan est compact : un trajet y prend les minutes qu'il prendrait
// dans les vrais couloirs, plus longs.
const V = { doc: 58, ide: 58, br: 58, ash: 52, cart: 48, run: 88, pt: 38, crew: 50 };
export const POIDS = [1, 1, 1.6, 3.2, 7];
export const LIMITE = [0, 0, 75, 28, 7];                          // au-delà, l'état d'un patient sur trois s'aggrave (ou la prise en charge vitale est en retard)
export const NOMS = { tri: "Trier", bilan: "Installer et prélever", exam: "Examiner", rea: "Réanimer", syn: "Donner les résultats", soin: "Soigner", move: "Emmener", back: "Ramener", bloc: "Opérer", lit: "Installer au lit", bell: "Répondre à la sonnette", arret: "Arrêt cardiaque", nais: "Accouchement", plug: "Brancher", unplug: "Débrancher", consult: "Consultation", kine: "Emmener en rééducation", clean: "Désinfecter", spill: "Nettoyer le sol" };
// Où se tient celui qui pousse : aux pieds du brancard, face à lui. C'est aussi le côté de la porte.
export const BRAS = 12.4;
const pushLoc = (l) => { const [x, y] = endOf(l), H = l.h === 0; return { n: l.n, m: l.salle, h: H ? Math.PI : -Math.PI / 2, in: H ? [[x + BRAS, y + 9], [x + BRAS, y]] : [[x, y + 26], [x, y + BRAS]] }; };
const plc = (l) => (l.push ??= pushLoc(l));

/** La gravité que tout le monde connaît, l'écran, le joueur, Pouls comme la règle « file » : celle du tri, celle que le SAMU annonce, ou celle que l'on voit quand l'état s'aggrave. Avant : 0. */
export const gravVue = (p) => (p.known || p.old || p.worse ? p.grav : 0);
/** Un cas léger va à la radio sur ses jambes, ou dans les bras : ni brancard, ni brancardier. */
export const aPied = (p, k) => k === "radio" && p.grav < 2 && p.info.age < 75 && ![18, 29, 43].includes(p.info.motif);
/** Qui fait le soin : recoudre ou remettre en place revient au médecin. */
export const soignant = (motif) => (SOIN_MED.includes(motif) ? "doc" : "ide");
/** Le nom d'une tâche : celui de son métier, ou ce qui la distingue (« Soulager la douleur »). */
export const nomDe = (T) => T.nom || NOMS[T.kind];
// Avec les dossiers papier, tout ce qui s'écrit prend un tiers de plus.
// Le spécialiste, qui rappelle ; le temps en salle ; puis, du cliché au compte rendu, en moyenne. Tout est resserré pour tenir en une heure : la page /urgences/ garde des délais réalistes.
export const AVISM = 9, DEPART = 15, SANSLIT = 30, POSE = { radio: 4, scan: 7, irm: 11 }, LECTURE = { radio: 4, scan: 7, irm: 8 };
/** Ce que l'hôpital n'a pas. Un lit de médecine ou de chirurgie en remplace un autre ; la réanimation, la psychiatrie, la maternité et la pédiatrie, non : sans elles, on transfère. */
const KIN = { med: ["geria", "chir", "cardio"], chir: ["med", "geria"], cardio: ["rea", "med"], geria: ["med", "chir"], rea: ["cardio"], psy: ["med"], pedia: ["mater", "med"], mater: ["med"] }, SEULS = ["rea", "psy", "mater", "pedia"];
export const possede = (H, k, ward) => { const c = (H.a_ ??= {}), n = ward ? k + ward : k; return (c[n] ??= H.places.some((q) => q.kind === k && (!ward || q.ward === ward || (!SEULS.includes(ward) && KIN[ward]?.includes(q.ward))))); };
/** Ni scanner ni IRM. */
export const sansScan = (H) => !possede(H, "scan") && !possede(H, "irm");
/** Pourquoi ce patient, dont on connaît la suite, ne peut pas rester ici ; ou null. */
export const ailleurs = (H, p, i = p.info) => (i.scan && p.grav > 2 && sansScan(H) ? "scan" : !(i.hosp || p.grav === 4) ? null : i.surg && !possede(H, "bloc") ? "bloc" : !possede(H, "lit", p.grav === 4 && !i.hosp ? (i.age < 15 ? "pedia" : "rea") : i.ward) ? (p.grav === 4 && !i.hosp ? (i.age < 15 ? "pedia" : "rea") : i.ward) : null);
const ECRIT = new Set(["tri", "bilan", "exam", "syn", "consult"]);

/* Un patient, une tâche, un brancard, un soignant : tous leurs champs dès la naissance, même vides. Des objets de même forme se lisent bien plus vite. */
class Patient { pt = true; id; info; grav; nom; c0; tm; wait = 0; ww = 0; open = 0; act = 0; need = null; moving = false; on_ = true; lie = false; sit = null; st = "in"; known; old; inn; place; doing; at; slow; bed; vit; cart; traite; seen; fl; vu; reste; nt; mv; pied; busy; bell; acts; scanT; scanM; ecgT; triT; tq; seat; amb; su; luT; pret; duo; montre; gT; seenAt; cardiac; late; lab; labT; cpr; syn; choc; dx; done; end; how; sursis; gone; stable; worse; avisT; trT; pour; on; crise; gone_; }
class Tache { id; key; kind; role; p; dur; est; t0; state = "open"; sig; here; start; place; by; go; cote; vire; sees; nom; dit; t1; phase; what; after; hurry; pret; pretT; mate; tard; dest; wheel; vt; coupe; spill; loc; img; pool; final; fugue; famille; v0; }
class Brancard { pro; wheel; id; at; h; rider; crew; mv; pusher; gone; bay; helico; }
class Soignant { role; nom; f; seed; id; staff = true; queue; cur = null; log; mv = null; pushing = null; home; off = null; part = null; hi; at; i_; job; las; dehors; }

export const createSim = (garde, H, { vue = false, on = () => {} } = {}) => {
  // Une copie : la garde sert aussi au rejeu de Pouls, on ne la touche pas. evs ne reçoit en plus que ce que la vue doit montrer (un transfert).
  garde = { ...garde, evs: [...garde.evs] };
  let now = 0, seq = 0, aid = 0, dirty = false, policy = null, plein = 0; const depuis = {}, vieux = [];
  const heap = [], staff = [], pts = [], carts = [], spills = [], open = [], done = [], cmds = [], occ = new Map(), down = {};
  const ds = { arr: 0, out: 0, psa: 0, worse: 0, late: 0, brut: 0, reo: 0, acts: 0, transf: 0 };
  const at = (t, f) => { heap.push([t, seq++, f]); for (let i = heap.length - 1; i > 0;) { const j = (i - 1) >> 1; if (heap[j][0] < heap[i][0] || (heap[j][0] === heap[i][0] && heap[j][1] < heap[i][1])) break; [heap[i], heap[j]] = [heap[j], heap[i]]; i = j; } };
  const pop = () => { const top = heap[0], last = heap.pop(); if (heap.length) { heap[0] = last; for (let i = 0; ;) { const l = 2 * i + 1; let m = i; for (const c of [l, l + 1]) if (c < heap.length && (heap[c][0] < heap[m][0] || (heap[c][0] === heap[m][0] && heap[c][1] < heap[m][1]))) m = c; if (m === i) break; [heap[i], heap[m]] = [heap[m], heap[i]]; i = m; } } return top; };
  // Un signal : ce que l'on attend. Un scénario rend (yield) des minutes ou un signal.
  const signal = () => ({ on: false, q: [], fire() { if (this.on) return; this.on = true; const q = this.q; this.q = []; for (const f of q) at(now, f); } });
  const run = (g) => { const k = { dead: false }, step = () => { if (k.dead) return; const r = g.next(); if (r.done) return; const v = r.value; if (typeof v === "number") at(now + v, step); else if (v.on) at(now, step); else v.q.push(step); }; step(); return k; };

  /* ---------- Se déplacer ---------- */
  const go = (a, loc, v) => { const len = H.length(a.at, loc), d = len / v; a.mv = { from: a.at, to: loc, t0: now, t1: now + d, path: undefined, tour: undefined }; a.at = loc; return d; };
  function* walk(a, loc, v) { yield go(a, loc, v); a.mv = null; }
  // S'arrêter en chemin : le lieu où l'on se trouve, accroché au couloir ou à la salle.
  const cut = (a) => {
    const m = a.mv; if (!m) return; a.mv = null; if (now >= m.t1) return; const r = H.route(m.from, m.to); let d = r.len * (now - m.t0) / (m.t1 - m.t0), i = 1; for (; i < r.pts.length; i++) { const s = Math.hypot(r.pts[i][0] - r.pts[i - 1][0], r.pts[i][1] - r.pts[i - 1][1]); if (d <= s || i === r.pts.length - 1) { const u = s ? Math.min(1, d / s) : 1, q = [r.pts[i - 1][0] + (r.pts[i][0] - r.pts[i - 1][0]) * u, r.pts[i - 1][1] + (r.pts[i][1] - r.pts[i - 1][1]) * u]; a.at = where(m, r, i, q); return; } d -= s; }
  };
  const noeuds = new Map(Object.entries(H.nodes).map(([k, p]) => [p, k]));      // d'un point du réseau à son nom
  const where = (m, r, i, q) => { if (r.dedans) return { n: m.to.n, m: m.to.m, h: m.to.h, in: [m.to.in[0], q] }; if (m.from.n === m.to.n) return { n: m.to.n, h: m.to.h, in: [m.to.in[0], q] }; const n0 = r.n0, k = r.pts.length - r.n1; if (i < n0) return { n: m.from.n, h: 0, in: [...r.pts.slice(i, n0).reverse(), q] }; if (i < k) { return { n: noeuds.get(r.pts[i]) ?? null, h: 0, in: [q] }; } return { n: m.to.n, h: 0, in: [...r.pts.slice(k, i), q] }; };

  /* ---------- L'attente ---------- */
  const mark = (p) => { const d = now - p.tm; p.tm = now; if (d > 0 && waiting(p)) { p.wait += d; p.ww += d * POIDS[p.grav]; } };
  const waiting = (p) => p.on_ && !p.act && !p.moving && (p.open > 0 || !!p.need);
  /* ---------- Les tâches ---------- */
  const task = (kind, role, p, dur, o = {}) => { const T = Object.assign(new Tache(), { id: ++seq, key: `${kind}${p ? p.id + "." + (p.nt = (p.nt || 0) + 1) : ":" + (++aid)}`, kind, role, p, dur, est: Math.round(dur), t0: now, state: "open", sig: signal(), here: signal(), start: signal(), ...o }); if (p) { mark(p); p.open++; } open.push(T); dirty = true; on("task", T); return T; };
  const begin = (T, s) => { if (T.state === "doing") return; T.state = "doing"; T.t1 = now; if (las(s) && !T.mate) T.dur *= 1.05; if (down.info > now && ECRIT.has(T.kind)) { T.dur *= 1.33; T.est = Math.round(T.est * 1.33); } if (T.p) { mark(T.p); T.p.open--; T.p.act = (T.p.act || 0) + 1; T.p.acts = T; if (T.sees && !T.p.seen) { T.p.seen = true; T.p.seenAt = now; } } T.start.fire(); seg(s, "act", T); on("begin", T); };
  // Quarante minutes d'activité dans l'heure sans souffler : les gestes s'allongent un peu, quel que soit celui qui dirige.
  const las = (s) => { if (now < 40) return (s.las = false); let d = 0; for (let i = s.log.length - 1; i >= 0; i--) { const g = s.log[i], b = g.t1 ?? now; if (b < now - 60) break; if (g.k === "act" || g.k === "walk") d += b - Math.max(g.t0, now - 60); } return (s.las = d > 40); };
  const finish = (T) => { T.state = "done"; T.t2 = now; if (T.p) { mark(T.p); T.p.act--; if (T.p.acts === T) T.p.acts = null; } const i = open.indexOf(T); if (i >= 0) open.splice(i, 1); if (T.p && !T.p.doing && !T.p.act) { const o = open.find((q) => q.p === T.p); T.p.doing = !o ? "se repose" : o.role === "doc" ? "attend le médecin" : o.role === "ide" ? "attend l'infirmière" : "attend un brancardier"; } done.push(T); ds.acts++; dirty = true; T.sig.fire(); on("done", T); };
  const abandon = (T) => { if (!["open", "queued", "go"].includes(T.state)) return; if (T.p) { mark(T.p); T.p.open--; } if (T.by) { const s = T.by; if (s.cur === T) { s.job.dead = true; cut(s); s.cur = null; seg(s, "idle"); at(now, () => next(s)); } else s.queue = s.queue.filter((q) => q !== T); } T.state = "gone"; T.by = null; const i = open.indexOf(T); if (i >= 0) open.splice(i, 1); dirty = true; T.sig.fire(); };
  // Le journal de chacun : marcher, faire, attendre, rien. C'est son emploi du temps.
  const seg = (s, k, T = null) => { const l = s.log[s.log.length - 1]; if (l && l.t0 === now) s.log.pop(); else if (l) l.t1 = now; s.log.push({ k, T, t0: now, t1: null }); };

  /* ---------- Les places ----------
     Attribuées toujours de la même façon, au plus grave puis au plus ancien : ce n'est pas au joueur de s'en occuper. */
  const needs = [], ready = (q) => !q.who && !q.dirty && (q.fixed || q.kind === "tri" || q.op || q.sit || q.cartOf);
  // Quand les étages sont pleins, la réanimation, la maternité et la pédiatrie gardent leurs propres lits.
  const HORS = ["rea", "mater", "pedia"], existe = (k, ward) => possede(H, k, ward);
  const find = (n) => { const l = H.places.filter((q) => ready(q) && !(down[q.mod.id] > now)); if (n.kind === "box") return n.p.grav === 4 ? l.find((q) => q.kind === "sauv") || l.find((q) => q.kind === "box") : l.find((q) => q.kind === "box") || (n.p.grav === 3 ? l.find((q) => q.kind === "sauv") : null); if (n.kind === "lit") { if (plein > now && !HORS.includes(n.ward)) return null; for (const w of [n.ward, ...(KIN[n.ward] || [])]) { const q = l.find((z) => z.ward === w); if (q) return q; } } else { const m = l.filter((q) => q.kind === n.kind); if (m.length < 2 || !n.p.place) return m[0]; const c = n.p.place.cart || n.p.place.pat; return m.reduce((a, q) => (H.length(c, q.side || q.pat) < H.length(c, a.side || a.pat) ? q : a)); /* plusieurs radios : la plus proche de celles qui sont libres */ } return null; };
  const allot = () => { needs.sort((a, b) => POIDS[b.p.grav] * 40 + now - b.t - (POIDS[a.p.grav] * 40 + now - a.t) || a.id - b.id); for (let i = 0; i < needs.length; i++) { const n = needs[i], q = find(n); if (!q) continue; q.who = n.p; needs.splice(i--, 1); n.q = q; n.sig.fire(); dirty = true; } };
  function* claim(p, kind, ward, max = 0) { const n = { p, kind, ward, t: now, id: ++seq, sig: signal() }; mark(p); needs.push(n); allot(); if (!n.q) p.need = kind; if (max && !n.q) { const las = () => { if (n.q) return; if (plein > now) return at(plein + 1, las); needs.splice(needs.indexOf(n), 1); n.sig.fire(); }; at(now + max, las); } if (!n.sig.on) yield n.sig; mark(p); p.need = null; return n.q; }
  const free = (q, dirty_ = true) => { q.who = null; if (dirty_) { q.dirty = true; run(cleaning(q)); } else allot(); };
  function* cleaning(q) { const T = task("clean", "ash", null, q.ward ? 4 : 2.5, { place: q }); yield T.sig; q.dirty = false; allot(); }
  // Un brancard rentre à la place vide la plus proche : un box qui n'en a plus, ou la réserve.
  const slotFor = (from) => { let b = null, bd = 1e9; for (const q of H.places) if ((q.kind === "dock" || q.kind === "box" || q.kind === "sauv") && !q.cartOf && !q.soon) { const d = H.length(from, q.cart); if (d < bd) { bd = d; b = q; } } if (b) b.soon = true; return b; };
  const dockCart = (from) => { let b = null, bd = 1e9; for (const q of H.places) if (q.kind === "dock" && q.cartOf && !q.cartOf.mv) { const d = H.length(from, q.cart); if (d < bd) { bd = d; b = q; } } return b; };
  const waitCart = []; const cartIn = () => { const f = waitCart.shift(); f?.fire(); };

  /* ---------- Les gens ---------- */
  const patient = (i, o = {}) => { const p = Object.assign(new Patient(), { id: ++aid, info: i, grav: o.known ? i.grav : i.app ?? i.grav, nom: i.nom, c0: now, tm: now }, o); pts.push(p); return p; };
  const quit = (p, how) => { mark(p); p.on_ = false; p.end = now; p.how = how; if (how === "home") { ds.out++; on("home", p); } if (how === "psa") ds.psa++; if (how === "reo") ds.reo++; };
  function* leave(p) { p.sit = null; p.lie = false; p.doing = "rentre chez " + (p.info.f ? "elle" : "lui"); yield* walk(p, H.west.exit, V.pt); p.gone = true; }
  function* step(p, loc, v = V.pt) { mark(p); p.moving = true; p.sit = null; p.lie = false; yield* walk(p, loc, v * (p.slow || 1)); mark(p); p.moving = false; }
  const seatOf = (p) => { const s = H.byId.hall.seats.concat(H.byId.hall.stands).find((q) => !occ.get(q)); if (s) occ.set(s, p); return s || H.byId.hall.stands[p.id % 5]; };
  const unseat = (p) => { const s = p.seat; if (s) { if (occ.get(s) === p) occ.delete(s); p.seat = null; if (!s.stand) asseoir(); } };
  // Un siège se libère : quelqu'un qui attendait un box debout s'y assoit.
  const asseoir = () => { const s = H.byId.hall.stands.find((q) => { const p = occ.get(q); return p && p.known && p.need === "box" && !p.place && !p.moving && !p.act && !p.gone_; }); if (!s) return; const p = occ.get(s); occ.delete(s); p.recase = true; run((function* () { yield* sitDown(p); p.recase = false; })()); };
  function* sitDown(p) { const s = (p.seat = seatOf(p)); yield* step(p, s.loc); if (!s.stand) p.sit = { pos: s.pos, z: 4.5 }; }
  const lieOn = (p, c) => { p.lie = true; p.sit = null; p.cart = c; c.rider = p; p.bed = null; };
  const bedIn = (p, q) => { if (p.cart) { p.cart.rider = null; p.cart = null; } p.lie = true; p.bed = q; p.at = q.pat; };

  // Le tri : un poste libre appelle le premier qui attend, sans attendre l'infirmière. Si elle vient pour quelqu'un d'autre, on échange.
  const toTri = (p, q) => { q.who = p; p.tq = q; run((function* () { unseat(p); mark(p); p.doing = "va au tri"; yield* step(p, q.pat); if (p.tq !== q) return; p.sit = { pos: q.sit, z: q.z }; p.doing = "attend l'infirmière au tri"; p.triT.here.fire(); })()); };
  const callTri = () => { for (const q of H.places) if (q.kind === "tri" && !q.who) { const T = open.filter((o) => o.kind === "tri" && o.state !== "doing" && !o.p.tq && !o.p.moving).sort((a, b) => !!b.by - !!a.by || a.t0 - b.t0)[0]; if (T) toTri(T.p, q); } };
  const swapTri = (p) => { if (p.tq || p.moving) return; const q = H.places.find((z) => z.kind === "tri" && z.who?.sit && ["open", "queued"].includes(z.who.triT.state)); if (!q) return; /* prévu pour plus tard : il rend la chaise aussi, sinon la même infirmière attendrait sans fin */ const o = q.who; o.tq = null; o.triT.here = signal(); o.doing = "attend d'être trié" + e(o); run(sitDown(o)); toTri(p, q); };

  let deskT = 0;
  function* walkin(p) {
    p.at = H.west.street; p.slow = p.info.age > 75 ? .72 : [0, 18].includes(p.info.motif) ? .62 : 1; p.on_ = false; p.doing = "arrive aux urgences"; yield* walk(p, H.byId.hall.spots.desk, V.pt * p.slow); ds.arr++; p.on_ = true; p.tm = p.c0 = now; p.doing = "s'enregistre à l'accueil";
    p.act++; deskT = Math.max(now, deskT) + .9; yield deskT - now; mark(p); p.act--; p.doing = "attend d'être trié" + e(p); watch(p);
    const T = task("tri", "ide", p, 4 * Math.sqrt(p.info.fe) + ((p.ecgT = p.info.ecg && [3, 6, 25].includes(p.info.motif)) ? 2.5 : 0), { est: 4 }); /* poitrine, malaise, palpitations : l'électrocardiogramme se fait au tri */ p.triT = T; callTri(); if (!p.tq) yield* sitDown(p); callTri(); yield T.sig; if (p.gone_) return; p.known = true; if (p.grav === 4 && p.gT == null) { p.gT = now; retard(p); }
    if (p.info.reo) { quit(p, "reo"); unseat(p); p.doing = "part vers la maison médicale"; return yield* leave(p); }
    p.doing = "attend qu'un box se libère"; if (!p.seat) yield* sitDown(p); const q = yield* claim(p, "box"); while (p.recase) yield .1; if (p.gone_) return free(q, false); if (p.col) { if (p.col.state === "doing") yield p.col.sig; else abandon(p.col); if (p.gone_) return free(q, false); } unseat(p); p.place = q; p.doing = "va au " + q.name.toLowerCase(); yield* step(p, q.pat); lieOn(p, q.cartOf); yield* care(p);
  }
  const e = (p) => (p.info.f ? "e" : "");
  // Attendre trop longtemps : partir, ou s'aggraver.
  const renoncer = (p) => { if (p.recase) return at(now + .5, () => renoncer(p)); if (p.seen || !p.on_ || p.place || p.moving || p.act) return; p.gone_ = true; for (const T of [...open]) if (T.p === p) abandon(T); if (p.tq) { p.tq.who = null; p.tq = null; callTri(); } const i = needs.findIndex((n) => n.p === p); if (i >= 0) needs.splice(i, 1); quit(p, "psa"); unseat(p); on("psa", p); run(leave(p)); };
  // Un cran plus grave. Au dernier, tout ce qui l'attend devient urgent, et une nouvelle montre se déclenche.
  const empirer = (p) => { if (p.seen || !p.on_ || p.grav > 3) return; mark(p); p.grav++; p.gT = now; p.worse = true; ds.worse++; dirty = true; on("worse", p); if (p.grav === 4) { for (const T of open) if (T.p === p) T.hurry = true; retard(p); allot(); } };
  /* La montre d'une urgence vitale ne compte que les minutes où quelqu'un pouvait venir : pour le joueur, pour la règle comme pour Pouls, avec le même calcul.
     Elle s'arrête quand tous les médecins, ou tous les infirmiers, tiennent déjà une autre urgence vitale ; quand toutes les places sont prises, sans une seule à nettoyer ; et pendant que l'on déplace le patient.
     Et elle laisse au moins le temps du trajet au plus proche. */
  const tient = (s, p) => { const T = s.cur; return !!T && T.hurry && T.p !== p && (T.state === "doing" || !!T.mate?.by); };
  const presents = (role, p) => staff.filter((s) => s.role === role && !s.off && !s.part && !tient(s, p));
  const tenable = (p) => !p.moving && !(p.need === "box" && !p.amb && H.places.every((q) => (q.kind !== "box" && q.kind !== "sauv") || (q.who && !q.who.gone_))) && ["doc", "ide"].every((r) => presents(r, p).length > 0);
  const trajet = (p, l) => Math.max(...["doc", "ide"].map((r) => { const d = presents(r, p).map((s) => H.length(pos(s), l) / V.run); return d.length ? Math.min(...d) : 0; }));
  const montre = (p, lim, pris, d = 0) => { let r = null; const tic = () => { if (pris() || !p.on_ || p.late) return; if (r == null) r = Math.max(lim, trajet(p, p.at) + 2); else if (tenable(p)) r -= .5; else { p.gT += .5; p.sursis = (p.sursis || 0) + .5; } if (r > 1e-6) return at(now + Math.min(.5, r), tic); ds.late++; p.late = true; on("late", p); }; at(now + d, tic); };
  // brut : les sept minutes de l'horloge, sans rien retrancher ; c'est le chiffre donné sur l'accueil.
  const retard = (p, d = 0) => { at(now + d + LIMITE[4], () => { if (!p.seen && p.on_ && !p.gone_) ds.brut++; }); montre(p, LIMITE[4], () => p.seen, d); };
  const watch = (p) => {
    const i = p.info; if (i.patience < Infinity) at(now + Math.max(35, i.patience * .42), () => renoncer(p));
    if (i.grav < 4 && LIMITE[i.grav] && i.uTri < .35) at(now + LIMITE[i.grav], () => empirer(p)); if (i.agg) at(now + i.agg, () => empirer(p)); if (i.col) at(now + i.col, () => colere(p));
  };
  // Trié, assis, et rien ne vient : il s'emporte. On lui parle, ou il s'en va.
  const colere = (p, n = 0) => {
    if (p.seen || !p.on_ || p.place || p.gone_) return; if (p.need !== "box" || !p.sit || p.act) { if (n < 4) at(now + 4, () => colere(p, n + 1)); return; }
    const T = (p.col = task("bell", "ide", p, 2.5, { nom: "Calmer un patient", loc: p.seat.loc, colere: true, est: 3 })); on("incident", { k: "colere", p }); at(now + 11, () => { if (T.state !== "doing" && T.state !== "done") renoncer(p); }); run((function* () { yield T.sig; p.col = null; })());
  };
  // La montre d'une urgence vitale part quand on peut la connaître : au tri si elle est venue à pied (walkin), quand le brancard s'arrête si le SAMU l'a annoncée.
  let sasT = 0, retour = 0;      // deux équipages ne partent pas au même instant, l'un dans l'autre
  function* ambulance(ev) {
    const p = patient(ev.i, { known: true, amb: true, st: "amb", at: H.west.amb }), C = Object.assign(new Brancard(), { pro: true, id: ++aid, at: H.west.amb, h: 0, rider: null, crew: ev.i.grav === 4 ? "smur" : ev.burst || ev.i.seed % 2 < 1 ? "vsav" : "ambulance" }); ds.arr++; carts.push(C); lieOn(p, C); p.slow = 1; p.doing = "arrive en ambulance"; on("amb", { p, C }); watch(p);
    const n = { p, kind: "box", t: now, id: ++seq, sig: signal() }; needs.push(n); allot(); let spot = null; const drive = function* (loc, v) { const d0 = Math.max(0, sasT - now); sasT = now + d0 + 1; if (d0) yield d0; mark(p); p.moving = true; const d = go(C, loc, v); p.at = loc; if (p.grav === 4 && !p.montre) { p.montre = true; p.gT = now + d; retard(p, d); } yield d; C.mv = null; mark(p); p.moving = false; };
    if (!n.q) { const L = [...H.west.corr, ...H.west.rang]; spot = L.find((c) => !occ.get(c)) || L[L.length - 1]; occ.set(spot, p); p.need = "box"; p.doing = "attend une place, sur le brancard des secours" + (spot.dehors ? ", devant l'entrée" : ""); yield* drive(spot, V.crew);
      // Une détresse vitale n'attend pas une place : on la réanime dans le sas, sur le brancard des secours. Si une place se libère avant que quelqu'un soit là, elle y va.
      if (p.grav === 4 && !n.sig.on) { const [x, y] = endOf(spot), L = { kind: "sas", name: "Sas des ambulances", side: spot, pat: spot, ...(spot.dehors ? { doc: H.at(spot.n, -Math.PI / 2, [-8, y + 6.2], [x + 3.6, y + 6.2]), ide: H.at(spot.n, Math.PI / 2, [-8, y - 5.8], [x - 2, y - 5.8]) } : { doc: H.at(spot.n, Math.PI, [x + 6.2, 35], [x + 6.2, y + 3.6]), ide: H.at(spot.n, 0, [x - 5.8, 35], [x - 5.8, y - 2]) }) }, l = duo("rea", p, 13 * p.info.fe, { place: L, sees: true, hurry: true, est: 13 }); run((function* () { for (const T of l) yield T.sig; if (l[0].state === "done") p.stable = true; })()); if (!n.sig.on) yield n.sig; if (l.every((T) => ["open", "queued", "go"].includes(T.state))) l.forEach(abandon); else for (const T of l) yield T.sig; }
      if (!n.sig.on) yield n.sig; mark(p); p.need = null; if (occ.get(spot) === p) occ.delete(spot); }
    const q = (p.place = n.q);
    // Le SMUR prévient : l'équipe peut déjà rejoindre le déchocage, et attendre le patient sur place.
    if (p.grav === 4 && !p.stable) { p.pret = signal(); p.duo = duo("rea", p, 13 * p.info.fe, { place: q, sees: true, hurry: true, est: 13, pret: p.pret, pretT: now + H.length(C.at, q.side) / V.crew + .8 }); } yield* drive(q.side, V.crew); p.moving = true; yield .5; mark(p); p.moving = false; C.rider = null; lieOn(p, q.cartOf); run((function* () { yield .3; const fin = now + H.length(C.at, H.west.amb) / V.crew, d1 = Math.max(0, retour + 1.2 - fin); retour = fin + d1; if (d1) yield d1; yield go(C, H.west.amb, V.crew); C.mv = null; C.gone = true; on("ambOut", C); })()); yield* care(p);
  }
  // Dans un box : l'infirmière et le médecin, dans l'ordre que l'on veut ; les examens ; la décision ; le soin ; la suite.
  // Ce que l'hôpital sait faire : sans IRM, un scanner ; sans l'un ni l'autre, on fera sans.
  const examens = (i) => { const l = []; if (i.radio && existe("radio")) l.push("radio"); if (i.scan) { const k = [i.irm ? "irm" : "scan", "scan", "irm"].find((q) => existe(q)); if (k) l.push(k); } return l; };
  // Les tubes partis au laboratoire. S'il est à l'arrêt, le résultat attend son retour.
  const labo = (p, m) => { p.lab = signal(); p.labT = now; const f = () => { if (down.labo > now) at(down.labo + 2, f); else p.lab.fire(); }; at(now + m, f); };
  function* care(p, deja = 0) {
    const i = p.info, D = DETAIL[i.motif], q = p.place; p.st = "box"; p.doing = "attend le médecin";
    if (deja) { p.seen = p.traite = true; p.fl = { bilan: 1, exam: 1 }; } else if (p.stable) { p.fl = { ...p.fl, bilan: 1, exam: 1 }; } else if (p.grav === 4) { const [a, b] = p.duo || duo("rea", p, 13 * i.fe, { place: q, sees: true, hurry: true, est: 13 }); p.pret?.fire(); yield a.sig; yield b.sig; p.stable = true; }
    else { const d = [0, 7, 10, 13][Math.min(3, p.grav)], a = task("bilan", "ide", p, 4.5 + (i.bio ? 1.5 : 0) + (i.ecg && !p.ecgT ? 2.5 : 0), { place: q, est: 6 }), b = task("exam", "doc", p, d * i.fe, { place: q, sees: true, est: d }); yield a.sig; if (i.bio) labo(p, 13 * i.fr); yield b.sig; if (i.cache > p.grav) { mark(p); p.grav = i.cache; } } p.vu = true;
    if (!deja && p.grav === 4 && i.bio && !p.lab) labo(p, 11 * i.fr);
    let read = 0; p.reste = deja < 2 ? examens(i) : []; while (p.reste.length) { const k = p.reste[0]; yield* image(p, k); p.reste = p.reste.slice(1); p.luT = now + LECTURE[k]; read = Math.max(read, now + LECTURE[k] * i.fr); }
    // Pas de scanner ici : un cas sérieux part tout de suite là où il y en a un ; pour les autres, un radiologue d'un autre hôpital donne son avis à distance.
    if (!deja && i.scan && sansScan(H)) { if (p.grav > 2) { p.su = true; p.dx = D[5]; return yield* transfert(p, "scan"); } p.telT = now; p.doing = "attend un avis à distance : pas de scanner ici"; yield AVISM * i.fr; p.telT = null; }
    if (read > now) { p.doing = "attend le compte rendu du radiologue"; yield read - now; } if (p.lab && !p.lab.on) { p.doing = "attend les résultats du laboratoire"; yield p.lab; }
    if (deja < 3 && (i.bio || i.radio || i.scan)) { p.doing = "attend les résultats"; const T = task("syn", "doc", p, 4, { place: q }); yield T.sig; }
    if (i.avis && deja < 3 && p.grav < 4) { p.avisT = now; p.doing = "attend l'avis du spécialiste"; yield AVISM * i.fr; } p.su = true;
    // Une urgence vitale ne rentre pas chez elle, quelle que soit la suite tirée au départ.
    const s = p.grav === 4 && !i.hosp ? { ...i, hosp: true, surg: false, ward: i.age < 15 ? "pedia" : "rea" } : i; if (s.hosp) p.dx = i.social ? D[4] + ", mais ne peut pas rentrer seul" + e(p) : D[5]; /* la conclusion, lue sur la fiche : jamais avant l'examen et les résultats */
    if (s.hosp && !deja && p.grav < 4) { p.doing = "attend son premier traitement"; const T = task("soin", "ide", p, 4, { place: q, nom: "Commencer le traitement", what: "Premier traitement", est: 4 }); yield T.sig; p.traite = true; }
    if (s.hosp) { const m = s.surg && !existe("bloc") ? "bloc" : !existe("lit", s.ward) ? s.ward : null; if (m || i.transf) return yield* transfert(p, m); }
    if (!s.hosp) { const c = CARE[i.motif]; if (c[0] > 3) { p.doing = "attend ses soins"; const d = Math.min(13, c[0] * .75), T = task("soin", soignant(i.motif), p, d * Math.sqrt(i.fe), { place: q, what: c[2], after: true, est: Math.round(d) }); yield T.sig; } p.dx = D[4]; p.done = true; p.doing = "rentre à la maison, soigné" + e(p); yield 1.2; p.cart.rider = null; p.cart = null; quit(p, "home"); p.st = "out"; p.at = q.pat; free(q); return yield* leave(p); }
    // Les urgences transmettent, puis le bloc opère avec sa propre équipe (p.opT, p.opM : depuis quand et pour combien de temps).
    if (s.surg && existe("reveil")) {
      p.doing = "attend le bloc opératoire"; const b = yield* claim(p, "bloc"); yield* carry(p, b); p.st = "bloc"; const [x, y] = duo("bloc", p, 5, { place: b, est: 5, nom: "Transmettre au bloc" }); yield x.sig; yield y.sig; p.act++; p.doing = "est au bloc, avec l'équipe de chirurgie"; p.opT = now; p.opM = 24 * i.fe; yield p.opM; mark(p); p.act--; p.opM = 0; const rv = yield* claim(p, "reveil"); yield* carry(p, rv, true); free(b); p.doing = "se réveille doucement"; p.act++; yield 14; mark(p); p.act--; const l = yield* claim(p, "lit", i.ward, SANSLIT); if (!l) { p.act = 0; return yield* transfert(p, "lit"); } yield* carry(p, l, true); free(rv); yield* settle(p, l); return;
    }
    // Au bout d'une demi-heure sans lit, on lui en trouve un ailleurs : il ne garde pas un box indéfiniment.
    p.doing = "attend un lit"; const l = yield* claim(p, "lit", s.ward, SANSLIT); if (!l) return yield* transfert(p, "lit"); yield* carry(p, l); yield* settle(p, l);
  }
  // Pas de lit pour lui ici : une ambulance vient le chercher à son brancard et l'emmène dans un autre hôpital.
  // pour : ce qui manque ici (une salle de modules.js), ou rien. Un cas vital part avec le SMUR.
  function* transfert(p, pour = null) {
    const q = p.bed && p.bed.kind !== "tri" && !p.cart ? p.bed : p.place, vital = p.grav === 4 || pour === "rea", i = { ...p.info, grav: vital ? 4 : 2, seed: 1 }, C = Object.assign(new Brancard(), { pro: true, id: ++aid, at: H.west.amb, h: 0, rider: null, crew: vital ? "smur" : "ambulance" }); p.trT = now; p.pour = pour; p.doing = "attend l'ambulance qui le transfère".replace(" le ", p.info.f ? " la " : " le "); on("incident", { k: "transfert", p, pour }); yield p.info.transf || 12; garde.evs.push({ t: now + 3, k: "amb", i, transfert: true }); yield 3; carts.push(C); on("transfert", { p, C, i });
    const d = Math.max(0, sasT - now); sasT = now + d + 1; if (d) yield d; yield go(C, q.side || q.pat, V.crew); C.mv = null; yield .8; mark(p); p.moving = true; p.inn = false; if (p.cart) p.cart.rider = null; lieOn(p, C); p.done = true; p.doing = "part vers un autre hôpital"; ds.transf++; quit(p, "transf"); free(q); on("incident", { k: "parti", p }); yield .3; const e = go(C, H.west.amb, V.crew); p.at = H.west.amb; yield e; C.mv = null; C.rider = null; C.gone = p.gone = true; on("ambOut", C);
  }
  function* settle(p, l) { p.st = "lit"; p.doing = "s'installe dans sa chambre"; const T = task("lit", "ide", p, 4, { place: l }); yield T.sig; p.done = true; p.inn = true; p.doing = "se repose"; quit(p, "lit"); }
  const duo = (kind, p, dur, o) => { const a = task(kind, "doc", p, dur, o), b = task(kind, "ide", p, dur, { ...o }); a.mate = b; b.mate = a; return [a, b]; };
  function* image(p, k) {
     p.doing = { radio: "attend que la radio se libère", scan: "attend que le scanner se libère", irm: "attend que l'IRM se libère" }[k]; const im = yield* claim(p, k); if (p.cart && aPied(p, k)) { const c = p.cart; c.rider = null; p.cart = null; p.pied = 1; p.doing = p.info.porte ? "va à la radio dans les bras" : "va à la radio à pied"; yield* step(p, im.pat); bedIn(p, im); p.pied = 2; p.act++; p.doing = "passe une radio"; im.busy = p; p.scanT = now; p.scanM = POSE[k]; yield p.scanM; mark(p); p.act--; p.scanM = 0; im.busy = null; p.bed = null; free(im, false); p.pied = 3; p.doing = "retourne dans son box"; yield* step(p, p.place.pat); lieOn(p, c); p.pied = 0; return; }
     p.doing = "attend de partir " + { radio: "à la radio", scan: "au scanner", irm: "à l'IRM" }[k]; const T = task("move", "br", p, 0, { place: p.place, dest: im, img: true, est: Math.round(H.length(p.place.cart, im.side) / V.cart) + 1 }); yield T.sig;
    p.act++; p.doing = "passe " + { radio: "une radio", scan: "un scanner", irm: "une IRM" }[k]; im.busy = p; p.scanT = now; p.scanM = POSE[k]; yield p.scanM; mark(p); p.act--; p.scanM = 0; im.busy = null; p.doing = "attend qu'on vienne le rechercher".replace("le ", p.info.f ? "la " : "le ");
    const B = task("back", "br", p, 0, { place: im, dest: p.place, est: Math.round(H.length(p.place.cart, im.side) / V.cart) }); yield B.sig;
  }
  function* carry(p, q, pool = false) { p.doing = "attend un brancardier"; const T = task("move", "br", p, 0, { place: p.bed || p.place, dest: q, pool, final: true, est: Math.round(H.length((p.bed || p.place).pat, q.side || q.pat) / V.cart) + 3 }); yield T.sig; p.place = q; }

  // Ceux qui viennent pour la journée, les mamans, ceux qui sont déjà là.
  function* chair(p, k) {
    if (!existe(k)) { pts.splice(pts.indexOf(p), 1); return; } p.at = H.west.street; p.on_ = false; p.known = true; p.doing = k === "consult" ? "vient pour une consultation" : "vient pour sa séance"; yield* walk(p, H.byId.hall.spots.desk2, V.pt); ds.arr++; p.on_ = true; p.tm = p.c0 = now; p.act++; p.doing = "s'enregistre à l'accueil"; yield .8; mark(p); p.act--; let q = H.places.find((z) => z.kind === k && ready(z)); if (!q) { p.doing = k === "consult" ? "attend que la salle de consultation se libère" : "attend qu'un fauteuil se libère"; yield* sitDown(p); q = yield* claim(p, k); unseat(p); } else q.who = p; p.place = q; p.doing = k === "consult" ? "va en consultation" : "va s'installer pour sa séance"; yield* step(p, q.pat); p.sit = { pos: q.sit, z: q.z, rec: q.rec };
    if (k === "consult") { p.doing = "attend le médecin, pour sa consultation"; const T = task("consult", "doc", p, 8 * (.8 + .4 * (p.info.seed % 1)), { place: q, sees: true, est: 8 }); yield T.sig; }
    else { p.doing = "attend l'infirmière, pour commencer sa séance"; const a = task("plug", "ide", p, 4, { place: q, what: k === "dialyse" ? "la dialyse" : "la perfusion" }); yield a.sig; p.act++; p.on = true; p.doing = k === "dialyse" ? "est en dialyse" : "reçoit sa chimiothérapie"; yield 48 + 10 * (p.info.seed % 1); mark(p); p.act--; p.on = false; p.doing = "a fini sa séance, attend d'être débranché" + e(p); const b = task("unplug", "ide", p, 3, { place: q }); yield b.sig; }
    p.done = true; quit(p, "home"); free(q); yield* leave(p);
  }
  const enceinte = (p) => { p.info = { ...p.info, motif: 45, grav: 2, hosp: true, surg: false, ward: "mater", bio: true, patience: Infinity }; p.grav = 2; };
  function* birth(p) {
    // Pas de maternité ici : on l'examine aux urgences, puis une ambulance l'emmène là où il y en a une.
    if (!existe("lit", "mater")) { enceinte(p); return yield* walkin(p); }
    p.at = H.west.street; p.on_ = false; p.known = true; p.slow = .7; p.belly = true; p.doing = "arrive pour accoucher"; yield* walk(p, H.byId.hall.spots.desk2, V.pt * .7); ds.arr++; p.on_ = true; p.tm = p.c0 = now; p.doing = "attend un lit en maternité"; const q = yield* claim(p, "lit", "mater", SANSLIT); if (!q) { enceinte(p); p.belly = false; p.doing = "attend qu'un box se libère"; const b = yield* claim(p, "box"); p.place = b; yield* step(p, b.pat); lieOn(p, b.cartOf); return yield* care(p); } p.place = q; p.doing = "monte en maternité"; yield* step(p, q.pat); bedIn(p, q); p.doing = "attend l'infirmière, pour l'installer"; const a = task("lit", "ide", p, 4, { place: q }); yield a.sig; p.doing = "a des contractions"; p.act++; yield 14; mark(p); p.act--; p.grav = 3; p.doing = "va accoucher : il faut un médecin et une infirmière"; const [x, y] = duo("nais", p, 12, { place: q, sees: true, hurry: true }); yield x.sig; yield y.sig; p.belly = false; p.baby = now; p.grav = 1; on("baby", p); p.done = true; p.inn = true; p.doing = "découvre son bébé"; quit(p, "lit");
  }
  // Ceux des étages : on part d'un même occupant, quel que soit celui qui dirige la garde ; s'il n'est pas dans son lit, le suivant.
  const alite = (p) => p.inn && !p.gone && !p.act && !p.open && !p.moving && !p.need && !p.busy && !!p.bed, occupant = (u, l = vieux) => { const n = l.length, k = Math.floor(u * n); for (let j = 0; j < n; j++) if (alite(l[(k + j) % n])) return l[(k + j) % n]; return null; };
  /** Quelqu'un des étages a besoin d'aide : g joue la scène, puis il se rendort. */
  const chambre = (p, grav, g) => { if (!p) return; const g0 = p.grav; p.on_ = p.busy = true; p.tm = now; p.grav = grav; run((function* () { yield* g(p); mark(p); p.on_ = p.busy = p.bell = false; p.grav = g0; p.doing = "se repose"; })()); };
  const EV = {
    // Déjà là quand vous prenez la garde : à examiner (0), à emmener en imagerie (1), à qui rendre ses résultats (2). Et un box à refaire.
    deja: (ev) => { const p = patient(ev.i, { known: true, at: H.west.street }), q = find({ kind: "box", p }); if (!q) { pts.pop(); return; } q.who = p; p.place = q; p.at = q.pat; ds.arr++; lieOn(p, q.cartOf); if (!ev.st) watch(p); run(care(p, ev.st)); },
    sale: () => { const q = H.places.find((z) => z.kind === "box" && ready(z)); if (q) { q.dirty = true; run(cleaning(q)); } },
    walk: (ev) => run(walkin(patient(ev.i))), amb: (ev) => run(ambulance(ev)), consult: (ev) => run(chair(patient(ev.i), "consult")), dialyse: (ev) => run(chair(patient(ev.i), "dialyse")), onco: (ev) => run(chair(patient(ev.i), "onco")), birth: (ev) => run(birth(patient(ev.i))),
    bell: (ev) => { const [nom, dur, grav, dit] = DEMANDES[Math.floor(ev.v * DEMANDES.length)]; chambre(occupant(ev.u), grav, function* (p) { p.bell = true; p.doing = "a sonné"; const T = task("bell", "ide", p, dur, { place: p.bed, nom, dit }); yield T.sig; }); },
    famille: (ev) => { const p = occupant(ev.u); if (p) on("incident", { k: "famille", p }); chambre(p, 1, function* (p) { p.doing = "a de la visite"; const T = task("bell", "doc", p, 3.5, { place: p.bed, nom: "Parler à la famille", famille: true }); yield T.sig; }); },
    avis: (ev) => { const p = occupant(ev.u); if (p) on("incident", { k: "avis", p }); chambre(p, ev.v < .35 ? 3 : 2, function* (p) { p.doing = "attend l'avis du médecin"; const T = task("exam", "doc", p, 5, { place: p.bed, nom: AVIS[Math.floor(ev.v * 97 % AVIS.length)] }); yield T.sig; }); },
    chute: (ev) => { const p = occupant(ev.u); if (p) on("incident", { k: "chute", p }); chambre(p, 3, function* (p) { p.doing = "est tombé" + e(p); const T = task("bell", "ide", p, 3.5, { place: p.bed, nom: "Relever un patient", est: 4 }); yield T.sig; p.doing = "attend le médecin"; const U = task("exam", "doc", p, 5, { place: p.bed, nom: "Examiner après une chute" }); yield U.sig; }); },
    // Il s'est levé et cherche la sortie : il faut aller le chercher dans le hall ; il retrouve ensuite son lit tout seul.
    fugue: (ev) => { const p = occupant(ev.u), l = H.byId.hall.stands, k = Math.floor(ev.v * (l.length - 1)); if (p) on("incident", { k: "fugue", p }); chambre(p, 2, function* (p) { const b = p.bed; p.inn = false; p.lie = false; p.bed = null; p.at = b.pat; p.doing = "cherche la sortie"; yield* step(p, l[k].loc, V.pt * .8); const T = task("bell", "ide", p, 2, { loc: l[k + 1].loc, nom: "Raccompagner un patient", fugue: true }); yield T.sig; p.doing = "retourne dans sa chambre"; yield* step(p, b.pat); bedIn(p, b); p.inn = true; }); },
    arret: (ev) => { const p = occupant(ev.u, vieux.filter((q) => q.place.ward === "cardio" || q.place.ward === "rea")) || occupant(ev.u); if (!p) return; p.on_ = true; p.busy = true; p.tm = now; p.grav = 4; p.info = { ...p.info, grav: 4, out_: true }; p.cardiac = true; p.late = false; on("arret", p); run((function* () { p.doing = "fait un arrêt cardiaque"; const [a, b] = duo("arret", p, 9, { place: p.bed, hurry: true, sees: true }); p.gT = now; montre(p, 6, () => a.start.on); a.tard = b.tard = () => { if (p.late) a.dur = b.dur = a.est = b.est = 13; }; yield a.sig; yield b.sig;
      // Le cœur est reparti : il faut le surveiller de près. Un brancardier, et un lit de réanimation s'il en reste un.
      const soins = p.info.age < 15 ? "pedia" : "rea";       /* un enfant est surveillé en pédiatrie */ if (p.bed.ward !== soins && !existe("lit", soins)) { p.cardiac = false; p.grav = 3; return yield* transfert(p, "rea"); }
      if (p.bed.ward !== soins) { p.cardiac = false; p.doing = "attend un lit de réanimation"; const old = p.bed, l = H.places.find((q) => q.ward === soins && ready(q)); if (l) { l.who = p; mark(p); yield* carry(p, l, true); free(old); } }
      mark(p); p.on_ = false; p.busy = false; p.cardiac = false; p.grav = 2; p.doing = "est stabilisé" + e(p); })()); },
    sortie: (ev) => { const p = occupant(ev.u); if (!p) return; const q = p.bed; p.busy = true; run((function* () { p.doing = "rentre à la maison"; yield 2; p.lie = false; p.bed = null; p.at = q.pat; p.inn = false; free(q); yield* leave(p); })()); },
    kine: (ev) => { const q = H.of("kine").find((q) => !q.who), p = occupant(ev.u); if (!p || !q || q.who) return; const b = p.bed; p.busy = true; p.on_ = true; p.tm = now; q.who = p; run((function* () { p.doing = "attend de partir en rééducation"; const T = task("kine", "br", p, 0, { place: b, dest: q, wheel: true, est: 3 + Math.round(H.length(b.pat, q.pat) / V.cart) }); yield T.sig; p.act++; p.doing = "refait quelques pas"; yield 22; mark(p); p.act--; const B = task("back", "br", p, 0, { place: q, dest: b, wheel: true, est: 2 + Math.round(H.length(b.pat, q.pat) / V.cart) }); yield B.sig; mark(p); p.on_ = false; q.who = null; p.busy = false; p.doing = "se repose"; })()); },
    spill: (ev) => { const ms = H.mods.filter((m) => m.id !== 'sas'), m = ms[Math.floor(ev.u * ms.length)], [x, y] = m.glo(8 + (m.w - 16) * ev.v, 62.6 + 1.2 * (ev.v - .5)), s = { id: ++aid, x, y, v: m.v, what: ev.what, r: 2.6 + 1.6 * ev.v, seed: ev.u * 99, t0: now }; spills.push(s); if (ev.fuite) on("incident", { k: "fuite", s }); run((function* () { s.T = task("spill", "ash", null, 3, { spill: s, loc: H.at(m.node, m.cap(-Math.PI / 2), m.v ? [x + 6.2, y + .5] : [x + .5, y + 6.2]) }); yield s.T.sig; s.done = now; yield 8; spills.splice(spills.indexOf(s), 1); })()); },
    // Une panne : une salle (scan, irm, radio, labo), l'informatique (info) ou l'ascenseur des lits (asc). Deux pannes peuvent se recouvrir.
    panne: (ev) => { const k = ev.mod, salle = k !== "info" && k !== "asc", dire = (on_) => (on_ && ev.tait ? 0 : salle ? on("panne", { mod: H.byId[k], on: on_ }) : on("incident", { k: "panne", quoi: k, on: on_ })); if (salle && !H.byId[k]) return; tomber(k, ev.m); dire(true); at(now + ev.m, () => { if (down[k] > now) return; dire(false); allot(); dirty = true; }); },
    coupure: (ev) => { tomber("info", ev.m); for (const m of H.mods) if (["scan", "irm", "radio"].includes(m.sorte)) tomber(m.id, ev.m); on("incident", { k: "coupure", on: true }); at(now + ev.m, () => { on("incident", { k: "coupure", on: false }); allot(); dirty = true; }); },
    lits: (ev) => { plein = Math.max(plein, now + ev.m); depuis.lits = now; dirty = true; on("incident", { k: "lits", on: true }); at(now + ev.m, () => { if (plein > now) return; on("incident", { k: "lits", on: false }); allot(); dirty = true; }); },
    alerte: (ev) => !ev.si?.every((i) => pts.some((p) => p.info === i && p.on_)) && ev.si ? 0 : on("incident", { k: "alerte", cle: ev.cle, n: ev.n }),
    // Quelqu'un doit partir : il finit ce qu'il fait, le reste de sa liste redevient à faire, et il revient plus tard. Jamais le dernier de son métier.
    absence: (ev) => { const l = staff.filter((s) => s.role === ev.role && !s.off && !s.part); if (l.length < 2) return; const s = l[Math.floor(ev.u * l.length)]; s.part = { cause: ev.cause, m: ev.m }; for (const T of [...s.queue]) release(T); dirty = true; on("incident", { k: "absence", s, cause: ev.cause }); if (!s.cur) next(s); },
    renfort: (ev) => { const s = engager(ev.qui, H.west.street); dirty = true; on("incident", { k: "renfort", s }); next(s); },
  };
  const tomber = (k, m) => { if (!(down[k] > now)) depuis[k] = now; down[k] = Math.max(down[k] || 0, now + m); dirty = true; };

  /* ---------- L'équipe ---------- */
  const homes = { doc: "poste", ide: "poste", br: "logis", ash: "logis" }, homeOf = (s) => { const m = H.mods.filter((m) => m.sorte === homes[s.role]), l = m[s.hi % m.length].spots.home; return l[Math.floor(s.hi / m.length) % l.length]; };      // plusieurs postes de soins : on s'y répartit
  // Seul au chevet, le médecin se tient du côté ouest, celui de l'infirmière : de l'autre, il cacherait le visage. S'il y a aussi un geste infirmier à faire, il le lui laisse.
  const ouest = (T) => T.role === "doc" && !T.mate && T.p && T.place && ["box", "sauv", "lit"].includes(T.place.kind) && !!T.place.ide && !open.some((o) => o.p === T.p && o.role === "ide");
  const locFor = (T) => (T.loc ? T.loc : ouest(T) ? T.place.ide : T.kind === "arret" ? (T.role === "doc" ? T.place.ide : T.place.doc) : T.kind === "tri" ? null : T.kind === "clean" ? T.place.foot || T.place.pat : T.role === "doc" ? T.place.doc : T.role === "br" ? (T.place.cart && !T.wheel && T.p?.cart ? plc(T.kind === "back" ? T.place.side : T.place.cart) : T.place.side ? T.place.pat : T.place.chair || T.place.pat) : T.place.ide || T.place.pat);
  /** Où l'on ira pour cette tâche : sert à estimer le trajet, pour le joueur comme pour Pouls. */
  const target = (T) => locFor(T) || H.of("tri")[0].ide;
  const sortir = (s) => { if (s.off) return; if (s.job) s.job.dead = true; cut(s); s.off = s.part.cause; s.home = false; seg(s, "off"); s.job = run((function* () { const ici = s.off === "malaise"; yield* walk(s, ici ? H.byId.pause?.spots.seats[0] || homeOf(s) : s.off === "smur" ? H.west.amb : H.west.exit, V[s.role]); s.dehors = !ici; yield s.part.m; s.dehors = false; s.off = s.part = null; on("incident", { k: "retour", s }); next(s); })()); };
  const next = (s) => {
    if (s.cur) return; if (s.part) return sortir(s); const T = s.queue.shift();
    if (!T) { seg(s, "idle"); dirty = true; s.job = run((function* () { yield .5; if (s.cur || s.queue.length) return; const h = homeOf(s); if (s.at !== h) yield* walk(s, h, V[s.role] * .8); s.home = true; })()); return; }
    s.home = false; s.cur = T; T.state = "go"; T.by = s; T.go = now; seg(s, "walk", T); s.job = run(work(s, T)); on("go", T);
  };
  const end = (s, T) => { finish(T); s.cur = null; next(s); };
  function* work(s, T) {
    const p = T.p, v = T.hurry ? V.run : V[s.role]; let loc = locFor(T);
    if (T.kind === "tri") {
      callTri(); swapTri(p); if (!p.tq) { yield* walk(s, H.at(H.byId.tri.node, 0, [H.byId.tri.x + 20, H.byId.tri.y + 52]), v); seg(s, "wait", T); while (!p.tq) { swapTri(p); yield .5; } }
      const q = p.tq; T.place = q; yield* walk(s, q.ide, v); if (!T.here.on) { T.state = "called"; seg(s, "wait", T); yield T.here; } begin(T, s); yield T.dur; p.tq = null; q.who = null; p.grav = Math.max(p.grav, p.info.grav); end(s, T); callTri(); return;
    }
    if (T.role === "br") return yield* porter(s, T);
    if (T.kind === "clean") {
      const q = T.place; if (!q.cartOf && !q.soon && q.cart && !q.fixed) { let d; while (!(d = dockCart(q.cart))) { const f = signal(); waitCart.push(f); seg(s, "wait", T); yield f; if (q.soon || q.cartOf) break; } if (d) { const c = d.cartOf; q.soon = true; c.took = true; /* un seul brancard par place : personne d'autre n'en apporte un */ d.cartOf = null; yield* walk(s, plc(d.cart), v); begin(T, s); yield* push(s, c, q.cart); q.cartOf = c; q.soon = false; } }
      yield* walk(s, q.pat || loc, v); begin(T, s); T.phase = "wipe"; yield T.dur * .45; if (q.foot) { yield* walk(s, q.foot, v); T.phase = "mop"; } yield T.dur * .55; return end(s, T);
    }
    // Le médicament se prend à la pharmacie, sur le chemin.
    yield* walk(s, loc, v); if (T.pret && !T.pret.on) { seg(s, "wait", T); T.state = "wait"; dirty = true; yield T.pret; }
    if (T.mate) { T.here.fire(); if (!T.mate.here.on) { seg(s, "wait", T); T.state = "wait"; dirty = true; at(now, () => degager(s)); yield T.mate.here; } }
    T.tard?.(); begin(T, s); if (p) p.doing = null; yield T.dur; if (T.kind !== "arret") return end(s, T);
    // Après un arrêt cardiaque, l'équipe en reparle une minute et demie avant de repartir ; le patient, lui, n'attend plus.
    finish(T); T.est = 1.5; T.apres = "Débriefing"; seg(s, "act", T); yield 1.5; s.cur = null; next(s);
  }
  // Les gestes à deux commencés dans le désordre : chacun attend un collègue qui attend ailleurs, et personne ne bougerait plus. M : un geste dans la file de z, où l'autre est déjà.
  // Si personne n'est en chemin vers z, il va d'abord là-bas, puis revient.
  const attend = (s) => s.cur?.state === "wait" && !!s.cur.mate && !s.cur.mate.here.on, venir = (M) => {
    const z = M?.by; if (!z || M.state !== "queued" || !attend(z) || !M.mate.by || !attend(M.mate.by) || M.mate.by.cur !== M.mate) return false; let w = z.cur.mate.by; for (let n = 0; w && w !== z && n < 9 && attend(w); n++) w = w.cur.mate.by; if (w && w !== z) return false;
    const T = z.cur; z.job.dead = true; z.cur = null; T.here = signal(); T.state = "queued"; z.queue = [M, T, ...z.queue.filter((q) => q !== M)]; next(z); dirty = true; return true; };
  const degager = (s) => { if (attend(s) && !venir(s.cur.mate)) for (const M of s.queue) if (M.mate && venir(M)) return; };
  function* push(s, c, loc) { s.pushing = c; c.pusher = s; const d = go(c, loc, V.cart); yield d; c.mv = null; s.pushing = null; c.pusher = null; s.at = plc(loc); s.mv = null; }
  function* porter(s, T) {
    const p = T.p, q = T.dest; let c;
    if (T.wheel) { yield* walk(s, T.place.pat, V.br); begin(T, s); yield 1; mark(p); p.moving = true; const W = Object.assign(new Brancard(), { wheel: true, id: ++aid, at: T.place.chair || T.place.pat, h: Math.PI / 2, rider: p }); carts.push(W); p.lie = false; p.sit = null; p.bed = null; p.cart = W; s.pushing = W; W.pusher = s; const to = q.chair || q.pat; yield go(W, to, V.cart); W.mv = null; s.pushing = null; s.at = to; p.at = q.pat; yield .5; carts.splice(carts.indexOf(W), 1); p.cart = null; if (q.fixed) bedIn(p, q); else p.sit = { pos: q.sit, z: q.z }; mark(p); p.moving = false; return end(s, T); }
    if (T.pool) { let d; while (!(d = dockCart(T.place.pat))) { const f = signal(); waitCart.push(f); yield f; } c = d.cartOf; d.cartOf = null; yield* walk(s, plc(d.cart), V.br); yield* push(s, c, T.place.side); begin(T, s); yield .5; lieOn(p, c); p.bed = null; s.at = plc(T.place.side); }
    else { c = p.cart; yield* walk(s, plc(T.kind === "back" ? T.place.side : T.place.cart), V.br); begin(T, s); yield .4; if (T.kind === "back") lieOn(p, c); }
    const from = p.place; if (T.final && !T.pool) { from.cartOf = null; }
    if (T.kind === "back") { const g = push(s, c, q.cart); yield .3; free(T.place, false); yield* g; p.at = q.pat; return end(s, T); }
    yield* push(s, c, q.side); if (q.ward && down.asc > now) { T.detour = true; yield 3; } yield .5; c.rider = null; if (T.img) { p.cart = c; p.bed = q; p.lie = true; return end(s, T); }
    bedIn(p, q); if (!T.pool && from && (from.kind === "box" || from.kind === "sauv")) free(from);
    // Le patient est arrivé : lui n'attend plus. Reste à ranger le brancard.
    mark(p); T.state = "done"; p.act--; p.acts = null; { const i = open.indexOf(T); if (i >= 0) open.splice(i, 1); } done.push(T); ds.acts++; T.t2 = now; T.sig.fire(); const sl = slotFor(q.side); if (sl) { T.tail = true; yield* push(s, c, sl.cart); sl.soon = false; sl.cartOf = c; c.took = false; if (sl.kind !== "dock") allot(); else cartIn(); } s.cur = null; next(s);
  }

  /* ---------- Les ordres ---------- */
  const freeOf = (s) => !s.cur && !s.queue.length && !s.off && !s.part;
  // Un soin que l'on peut laisser en plan pour une urgence vitale : il sera à recommencer.
  const SEUL = ["bilan", "exam", "syn", "soin", "lit", "bell", "consult", "plug", "unplug"], coupable = (s) => !!s.cur && s.cur.state === "doing" && !s.pushing && !s.cur.hurry && SEUL.includes(s.cur.kind);
  const laisser = (s) => { const T = s.cur, p = T.p; s.job.dead = true; s.cur = null; mark(p); p.act--; if (p.acts === T) p.acts = null; p.open++; T.state = "open"; T.by = null; T.coupe = (T.coupe || 0) + 1; seg(s, "idle"); on("coupe", T); };
  const assign = (T, s, { front = false, by = "joueur", coupe = false } = {}) => {
    if (!T || T.role !== s.role || s.off || s.part || ["doing", "done", "gone", "called", "wait"].includes(T.state)) return false; if (T.by === s) return false; const x = coupe && coupable(s) && T !== s.cur; if (x) { laisser(s); front = true; }
    if (T.by) release(T); T.by = s; if (T.state === "open") T.state = "queued"; if (front) s.queue.unshift(T); else s.queue.push(T); cmds.push({ t: now, k: "a", key: T.key, s: s.id, front, by, coupe: x, T, S: s }); if (!s.cur) { if (s.job) s.job.dead = true; cut(s); next(s); } else if (T.mate) venir(T); dirty = true; return true;
  };
  const release = (T) => { const s = T.by; if (!s) return; T.by = null; if (s.cur === T) { if (T.state !== "go") return; s.job.dead = true; cut(s); s.cur = null; seg(s, "idle"); T.state = "open"; at(now, () => next(s)); } else { s.queue = s.queue.filter((q) => q !== T); T.state = "open"; } const o = T.mate?.by; if (o && attend(o)) at(now, () => degager(o)); };
  const drop = (T, { by = "joueur" } = {}) => { if (!T.by || (T.state !== "go" && T.state !== "queued") || (T.by.pushing)) return false; if (T.state === "go" && T.role === "br" && T.pool) return false; release(T); cmds.push({ t: now, k: "d", key: T.key, by }); dirty = true; return true; };
  /** Minutes avant que s soit libre, et d'où il partirait. */
  const avail = (s) => { if (s.off || s.part) return { t: 99, loc: s.at }; let t = 0, loc = s.at; const rest = (T, first) => { const L = target(T); if (first) { if (T.state === "doing") { t = Math.max(.3, T.t1 + (T.est || T.dur) - now); if (T.role === "br") { t = Math.max(.5, (s.pushing?.mv?.t1 ?? now + 1) - now) + 1; loc = T.dest.side || T.dest.pat; return; } } else t = Math.max(0, (s.mv?.t1 ?? now) - now) + T.est; } else t += H.length(loc, L) / V[s.role] + T.est; loc = T.role === "br" ? T.dest.side || T.dest.pat : L; }; if (s.cur) rest(s.cur, true); for (const T of s.queue) rest(T, false); return { t, loc }; };
  /** Où est quelqu'un, là, tout de suite : un lieu d'où partir. */
  const pos = (a) => { const m = a.mv; if (!m) return a.at; if (m._t === now && m._a === a.at) return m._l; const o = { at: a.at, mv: m }; cut(o); m._t = now; m._a = a.at; return (m._l = o.at); };
  const travel = (loc, T) => { const L = target(T); return H.length(loc, L) / (T.hurry ? V.run : V[T.role]) + (T.pool ? 3 : 0); };

  /* ---------- Le départ ---------- */
  for (const q of H.places) { q.who = null; q.dirty = false; q.cartOf = null; q.busy = null; q.soon = false; if (q.kind === "box" || q.kind === "sauv" || q.kind === "dock") { const c = Object.assign(new Brancard(), { id: ++aid, at: q.cart, h: q.h, rider: null }); carts.push(c); q.cartOf = c; } }
  let engager; { const cnt = {}; engager = (o, at_ = null) => { const s = Object.assign(new Soignant(), o, { id: staff.length, queue: [], log: [], home: !at_ }), g = homes[s.role]; s.hi = cnt[g] = (cnt[g] ?? -1) + 1; s.at = at_ || homeOf(s); staff.push(s); seg(s, "idle"); return s; }; for (const o of garde.staff) engager(o); }
  // Déjà dans les étages : deux lits sur trois. Un hôpital à profil a aussi les siens : des enfants, de jeunes mères, des anciens, des patients de psychiatrie.
  const couche = (q, i, o = {}) => { const p = patient(i, { known: true, old: true, inn: true, on_: false, st: "lit", place: q, doing: "se repose", at: q.pat, ...o }); q.who = p; bedIn(p, q); vieux.push(p); };
  if (garde.lieu) { const n = {}; let j = 0; for (const q of H.places) if (q.ward) { const l = garde.inn[q.ward], z = l ? l[(n[q.ward] = (n[q.ward] ?? -1) + 1) % l.length] : garde.inn[j++]; if (z && z.u < (q.ward === "mater" ? .4 : q.ward === "pedia" ? .5 : .66)) couche(q, z.i, q.ward === "pedia" ? {} : { slow: .8 }); } }
  else { const beds = H.places.filter((q) => q.ward && q.ward !== "mater" && q.ward !== "pedia"), pd = H.places.filter((q) => q.ward === "pedia"); let k = 0; for (const [j, q] of beds.entries()) if (garde.inn[j] && garde.inn[j].u < .66) { const p = patient(garde.inn[j].i, { known: true, old: true, inn: true, on_: false, st: "lit", place: q, doing: "se repose", at: q.pat, slow: .8 }); q.who = p; bedIn(p, q); vieux.push(p); k++; } const j = 59, kid = pd[0] && patient({ ...garde.inn[j].i, age: 7, nom: garde.inn[j].i.f ? "Rose" : "Sami" }, { known: true, old: true, inn: true, on_: false, st: "lit", place: pd[0], doing: "se repose", at: pd[0].pat }); if (kid) { pd[0].who = kid; bedIn(kid, pd[0]); vieux.push(kid); } }
  for (const ev of [...garde.evs]) at(ev.t, () => EV[ev.k](ev));

  const advance = (to) => { while (heap.length && heap[0][0] <= to) { const [t, , f] = pop(); now = Math.max(now, t); f(); if (dirty && policy && !(heap.length && heap[0][0] <= now)) { dirty = false; policy(S); } } now = Math.max(now, to); };
  const settleAll = () => { for (const p of pts) mark(p); };
  const S = {
    garde, H, staff, pts, carts, spills, open, done, cmds, ds, down, depuis, needs, assign, coupable, drop, avail, travel, pos, target, advance, freeOf, V, waiting,
    get now() { return now; }, get plein() { return plein > now; }, enPanne: (k) => down[k] > now, set policy(f) { policy = f; dirty = true; if (f) f(S); }, get policy() { return policy; }, poke: () => { dirty = true; }, reveil: (t) => at(Math.max(now, t), () => { dirty = true; }),
    task: (key) => open.find((T) => T.key === key),
    /** Où l'on en est : l'attente par patient, en minutes ; et la même, pesée par la gravité. */
    score: () => { settleAll(); let n = 0, w = 0, ww = 0; for (const p of pts) if (p.wait > 0 || (p.on_ && !p.old) || p.end) { if (!p.old) n++; w += p.wait; ww += p.ww; } return { n, wait: n ? w / n : 0, ww: n ? ww / n : 0, total: w, ...ds }; },
  };
  return S;
};

/** Donne à une garde les ordres d'une autre, jusqu'à la minute T. */
export const appliquer = (S, cmds, T) => { for (const c of cmds) { if (c.t > T) break; S.advance(c.t); const q = S.task(c.key); if (!q) continue; if (c.k === "a") S.assign(q, S.staff[c.s], { front: c.front, by: c.by, coupe: c.coupe }); else S.drop(q); } S.advance(T); };
/** Rejoue des ordres donnés ; jusqu'à T0 ceux du joueur, ensuite Pouls (ou personne). */
export const rejouer = (garde, H, cmds, { until = garde.duree, T0 = Infinity, policy = null, auto = null } = {}) => {
  const S = createSim(garde, H); if (auto) S.policy = auto;
  appliquer(S, cmds, Math.min(T0, until)); if (T0 < until) S.policy = policy; S.advance(until); return S;
};
