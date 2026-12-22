// Le moteur du jeu : une simulation à événements, sans dessin et sans hasard. Même garde, mêmes ordres, même résultat, à la
// seconde près ; c'est ce qui permet de rejouer la garde du joueur, et de la confier à Pouls à partir de n'importe quelle minute.
//
// Le temps est en minutes depuis le début de la garde. Chaque patient suit un scénario (une fonction génératrice) qui ouvre des
// tâches ; une tâche attend qu'on lui envoie quelqu'un. Qui envoyer, et dans quel ordre : c'est tout le jeu.
import { CARE, DETAIL, TRAUMA } from "../hero/data.js";
import { DUREE } from "./garde.js";
import { endOf } from "./hopital.js";

// Les vitesses, en unités (10 cm) par minute de jeu. Le plan est compact : un trajet y prend les minutes qu'il prendrait
// dans les vrais couloirs, plus longs.
const V = { doc: 58, ide: 58, br: 58, ash: 52, cart: 48, run: 88, pt: 38, crew: 50 };
export const POIDS = [1, 1, 1.6, 3.2, 7];
export const LIMITE = [0, 0, 75, 28, 7];                          // au-delà, l'état s'aggrave (ou la prise en charge vitale est en retard)
export const NOMS = { tri: "Trier", bilan: "Installer et prélever", exam: "Examiner", rea: "Réanimer", syn: "Donner les résultats", soin: "Soigner", move: "Emmener", back: "Ramener", bloc: "Opérer", lit: "Installer au lit", bell: "Répondre à la sonnette", arret: "Arrêt cardiaque", nais: "Accouchement", plug: "Brancher", unplug: "Débrancher", consult: "Consultation", kine: "Emmener en rééducation", clean: "Désinfecter", spill: "Nettoyer le sol" };
// Où se tient celui qui pousse : aux pieds du brancard, face à lui. C'est aussi le côté de la porte.
export const BRAS = 12.4;
const pushLoc = (l) => { const [x, y] = endOf(l), H = l.h === 0; return { n: l.n, m: l.salle, h: H ? Math.PI : -Math.PI / 2, in: H ? [[x + BRAS, y + 9], [x + BRAS, y]] : [[x, y + 26], [x, y + BRAS]] }; };
const plc = (l) => (l.push ??= pushLoc(l));

export const createSim = (garde, H, { vue = false, on = () => {} } = {}) => {
  let now = 0, seq = 0, aid = 0, dirty = false, policy = null;
  const heap = [], staff = [], pts = [], carts = [], spills = [], open = [], done = [], cmds = [], occ = new Map(), down = {};
  const ds = { arr: 0, out: 0, psa: 0, worse: 0, late: 0, reo: 0, acts: 0 };
  const at = (t, f) => { heap.push([t, seq++, f]); for (let i = heap.length - 1; i > 0;) { const j = (i - 1) >> 1; if (heap[j][0] < heap[i][0] || (heap[j][0] === heap[i][0] && heap[j][1] < heap[i][1])) break; [heap[i], heap[j]] = [heap[j], heap[i]]; i = j; } };
  const pop = () => { const top = heap[0], last = heap.pop(); if (heap.length) { heap[0] = last; for (let i = 0; ;) { const l = 2 * i + 1; let m = i; for (const c of [l, l + 1]) if (c < heap.length && (heap[c][0] < heap[m][0] || (heap[c][0] === heap[m][0] && heap[c][1] < heap[m][1]))) m = c; if (m === i) break; [heap[i], heap[m]] = [heap[m], heap[i]]; i = m; } } return top; };
  // Un signal : ce que l'on attend. Un scénario rend (yield) des minutes ou un signal.
  const signal = () => ({ on: false, q: [], fire() { if (this.on) return; this.on = true; const q = this.q; this.q = []; for (const f of q) at(now, f); } });
  const run = (g) => { const k = { dead: false }, step = () => { if (k.dead) return; const r = g.next(); if (r.done) return; const v = r.value; if (typeof v === "number") at(now + v, step); else if (v.on) at(now, step); else v.q.push(step); }; step(); return k; };

  /* ---------- Se déplacer ---------- */
  const go = (a, loc, v) => { const len = H.length(a.at, loc), d = len / v; a.mv = { from: a.at, to: loc, t0: now, t1: now + d }; a.at = loc; return d; };
  function* walk(a, loc, v) { yield go(a, loc, v); a.mv = null; }
  // S'arrêter en chemin : le lieu où l'on se trouve, accroché au couloir ou à la salle.
  const cut = (a) => {
    const m = a.mv; if (!m) return; a.mv = null; if (now >= m.t1) return; const r = H.route(m.from, m.to); let d = r.len * (now - m.t0) / (m.t1 - m.t0), i = 1; for (; i < r.pts.length; i++) { const s = Math.hypot(r.pts[i][0] - r.pts[i - 1][0], r.pts[i][1] - r.pts[i - 1][1]); if (d <= s || i === r.pts.length - 1) { const u = s ? Math.min(1, d / s) : 1, q = [r.pts[i - 1][0] + (r.pts[i][0] - r.pts[i - 1][0]) * u, r.pts[i - 1][1] + (r.pts[i][1] - r.pts[i - 1][1]) * u]; a.at = where(m, r, i, q); return; } d -= s; }
  };
  const where = (m, r, i, q) => { if (r.dedans) return { n: m.to.n, m: m.to.m, h: m.to.h, in: [m.to.in[0], q] }; if (m.from.n === m.to.n) return { n: m.to.n, h: m.to.h, in: [m.to.in[0], q] }; const n0 = r.n0, k = r.pts.length - r.n1; if (i < n0) return { n: m.from.n, h: 0, in: [...r.pts.slice(i, n0).reverse(), q] }; if (i < k) { const p = r.pts[i]; let id = null; for (const z in H.nodes) if (H.nodes[z] === p) { id = z; break; } return { n: id, h: 0, in: [q] }; } return { n: m.to.n, h: 0, in: [...r.pts.slice(k, i), q] }; };

  /* ---------- L'attente ---------- */
  const mark = (p) => { const d = now - p.tm; p.tm = now; if (d > 0 && waiting(p)) { p.wait += d; p.ww += d * POIDS[p.grav]; } };
  const waiting = (p) => p.on_ && !p.act && !p.moving && (p.open > 0 || !!p.need);
  /* ---------- Les tâches ---------- */
  const task = (kind, role, p, dur, o = {}) => { const T = { id: ++seq, key: `${kind}${p ? p.id + "." + (p.nt = (p.nt || 0) + 1) : ":" + (++aid)}`, kind, role, p, dur, est: Math.round(dur), t0: now, state: "open", sig: signal(), here: signal(), start: signal(), ...o }; if (p) { mark(p); p.open++; } open.push(T); dirty = true; on("task", T); return T; };
  const begin = (T, s) => { if (T.state === "doing") return; T.state = "doing"; T.t1 = now; if (T.p) { mark(T.p); T.p.open--; T.p.act = (T.p.act || 0) + 1; T.p.acts = T; if (T.sees && !T.p.seen) { T.p.seen = true; T.p.seenAt = now; } } T.start.fire(); seg(s, "act", T); on("begin", T); };
  const finish = (T) => { T.state = "done"; T.t2 = now; if (T.p) { mark(T.p); T.p.act--; if (T.p.acts === T) T.p.acts = null; } const i = open.indexOf(T); if (i >= 0) open.splice(i, 1); done.push(T); ds.acts++; dirty = true; T.sig.fire(); on("done", T); };
  const abandon = (T) => { if (T.state !== "open" && T.state !== "go") return; if (T.p) { mark(T.p); T.p.open--; } if (T.by) { const s = T.by; if (s.cur === T) { s.job.dead = true; cut(s); s.cur = null; seg(s, "idle"); at(now, () => next(s)); } else s.queue = s.queue.filter((q) => q !== T); } T.state = "gone"; T.by = null; const i = open.indexOf(T); if (i >= 0) open.splice(i, 1); dirty = true; T.sig.fire(); };
  // Le journal de chacun : marcher, faire, attendre, rien. C'est son emploi du temps.
  const seg = (s, k, T = null) => { const l = s.log[s.log.length - 1]; if (l && l.t0 === now) s.log.pop(); else if (l) l.t1 = now; s.log.push({ k, T, t0: now, t1: null }); };

  /* ---------- Les places ----------
     Attribuées toujours de la même façon, au plus grave puis au plus ancien : ce n'est pas au joueur de s'en occuper. */
  const needs = [], ready = (q) => !q.who && !q.dirty && (q.fixed || q.kind === "tri" || q.op || q.sit || q.cartOf);
  const KIN = { med: ["geria", "chir", "cardio"], chir: ["med", "geria"], cardio: ["rea", "med"], geria: ["med", "chir"], rea: ["cardio"], psy: ["med"], pedia: ["mater", "med"], mater: ["med"] };
  const find = (n) => { const l = H.places.filter((q) => ready(q) && !(down[q.mod.id] > now)); if (n.kind === "box") return n.p.grav === 4 ? l.find((q) => q.kind === "sauv") || l.find((q) => q.kind === "box") : l.find((q) => q.kind === "box") || (n.p.grav === 3 ? l.find((q) => q.kind === "sauv") : null); if (n.kind === "lit") for (const w of [n.ward, ...(KIN[n.ward] || [])]) { const q = l.find((z) => z.ward === w); if (q) return q; } else return l.find((q) => q.kind === n.kind); return null; };
  const allot = () => { needs.sort((a, b) => POIDS[b.p.grav] * 40 + now - b.t - (POIDS[a.p.grav] * 40 + now - a.t) || a.id - b.id); for (let i = 0; i < needs.length; i++) { const n = needs[i], q = find(n); if (!q) continue; q.who = n.p; needs.splice(i--, 1); n.q = q; n.sig.fire(); dirty = true; } };
  function* claim(p, kind, ward) { const n = { p, kind, ward, t: now, id: ++seq, sig: signal() }; mark(p); needs.push(n); allot(); if (!n.q) p.need = kind; if (!n.sig.on) yield n.sig; mark(p); p.need = null; return n.q; }
  const free = (q, dirty_ = true) => { q.who = null; if (dirty_) { q.dirty = true; run(cleaning(q)); } else allot(); };
  function* cleaning(q) { const T = task("clean", "ash", null, q.ward ? 4 : 2.5, { place: q }); yield T.sig; q.dirty = false; allot(); }
  // Un brancard rentre à la place vide la plus proche : un box qui n'en a plus, ou la réserve.
  const slotFor = (from) => { let b = null, bd = 1e9; for (const q of H.places) if ((q.kind === "dock" || q.kind === "box" || q.kind === "sauv") && !q.cartOf && !q.soon) { const d = H.length(from, q.cart); if (d < bd) { bd = d; b = q; } } if (b) b.soon = true; return b; };
  const dockCart = (from) => { let b = null, bd = 1e9; for (const q of H.places) if (q.kind === "dock" && q.cartOf && !q.cartOf.mv) { const d = H.length(from, q.cart); if (d < bd) { bd = d; b = q; } } return b; };
  const waitCart = []; const cartIn = () => { const f = waitCart.shift(); f?.fire(); };

  /* ---------- Les gens ---------- */
  const patient = (i, o = {}) => { const p = { pt: true, id: ++aid, info: i, grav: i.grav, nom: i.nom, c0: now, tm: now, wait: 0, ww: 0, open: 0, act: 0, need: null, moving: false, on_: true, lie: false, sit: null, st: "in", ...o }; pts.push(p); return p; };
  const quit = (p, how) => { mark(p); p.on_ = false; p.end = now; p.how = how; if (how === "home") ds.out++; if (how === "psa") ds.psa++; if (how === "reo") ds.reo++; };
  function* leave(p) { p.sit = null; p.lie = false; p.doing = "rentre chez " + (p.info.f ? "elle" : "lui"); yield* walk(p, H.west.exit, V.pt); p.gone = true; }
  function* step(p, loc, v = V.pt) { mark(p); p.moving = true; p.sit = null; p.lie = false; yield* walk(p, loc, v * (p.slow || 1)); mark(p); p.moving = false; }
  const seatOf = (p) => { const s = H.byId.hall.seats.concat(H.byId.hall.stands).find((q) => !occ.get(q)); if (s) occ.set(s, p); return s || H.byId.hall.stands[p.id % 5]; };
  const unseat = (p) => { if (p.seat) { if (occ.get(p.seat) === p) occ.delete(p.seat); p.seat = null; } };
  function* sitDown(p) { const s = (p.seat = seatOf(p)); yield* step(p, s.loc); if (!s.stand) p.sit = { pos: s.pos, z: 4.5 }; }
  const lieOn = (p, c) => { p.lie = true; p.sit = null; p.cart = c; c.rider = p; p.bed = null; };
  const bedIn = (p, q) => { if (p.cart) { p.cart.rider = null; p.cart = null; } p.lie = true; p.bed = q; p.at = q.pat; };

  // Le tri : un poste libre appelle le premier qui attend, sans attendre l'infirmière. Si elle vient pour quelqu'un d'autre, on échange.
  const toTri = (p, q) => { q.who = p; p.tq = q; run((function* () { unseat(p); mark(p); p.doing = "va au tri"; yield* step(p, q.pat); if (p.tq !== q) return; p.sit = { pos: q.sit, z: q.z }; p.doing = "attend l'infirmière au tri"; p.triT.here.fire(); })()); };
  const callTri = () => { for (const q of H.places) if (q.kind === "tri" && !q.who) { const T = open.filter((o) => o.kind === "tri" && o.state !== "doing" && !o.p.tq && !o.p.moving).sort((a, b) => !!b.by - !!a.by || a.t0 - b.t0)[0]; if (T) toTri(T.p, q); } };
  const swapTri = (p) => { if (p.tq || p.moving) return; const q = H.places.find((z) => z.kind === "tri" && z.who?.sit && z.who.triT.state === "open"); if (!q) return; const o = q.who; o.tq = null; o.triT.here = signal(); o.doing = "attend d'être trié" + e(o); run(sitDown(o)); toTri(p, q); };

  let deskT = 0;
  function* walkin(p) {
    p.at = H.west.street; p.slow = p.info.age > 75 ? .72 : [0, 18].includes(p.info.motif) ? .62 : 1; p.on_ = false; p.doing = "arrive aux urgences"; yield* walk(p, H.byId.hall.spots.desk, V.pt * p.slow); ds.arr++; p.on_ = true; p.tm = p.c0 = now; p.doing = "s'enregistre à l'accueil";
    p.act++; deskT = Math.max(now, deskT) + .9; yield deskT - now; mark(p); p.act--; p.doing = "attend d'être trié" + e(p); watch(p);
    const T = task("tri", "ide", p, 4 * Math.sqrt(p.info.fe)); p.triT = T; callTri(); if (!p.tq) yield* sitDown(p); callTri(); yield T.sig; if (p.gone_) return; p.known = true;
    if (p.info.reo) { quit(p, "reo"); unseat(p); p.doing = "part vers la maison médicale"; return yield* leave(p); }
    p.doing = "attend un box"; if (!p.seat) yield* sitDown(p); const q = yield* claim(p, "box"); if (p.gone_) return free(q, false); unseat(p); p.place = q; p.doing = "va au " + q.name.toLowerCase(); yield* step(p, q.pat); lieOn(p, q.cartOf); yield* care(p);
  }
  const e = (p) => (p.info.f ? "e" : "");
  // Attendre trop longtemps : partir, ou s'aggraver.
  const watch = (p) => {
    if (p.info.patience < Infinity) at(now + Math.max(35, p.info.patience * .42), () => { if (p.seen || !p.on_ || p.place || p.moving || p.act) return; p.gone_ = true; for (const T of [...open]) if (T.p === p) abandon(T); if (p.tq) { p.tq.who = null; p.tq = null; callTri(); } const i = needs.findIndex((n) => n.p === p); if (i >= 0) needs.splice(i, 1); quit(p, "psa"); unseat(p); on("psa", p); run(leave(p)); });
    if (LIMITE[p.info.grav]) at(now + LIMITE[p.info.grav], () => { if (p.seen || !p.on_) return; if (p.info.grav === 4) { ds.late++; p.late = true; on("late", p); return; } mark(p); p.grav++; p.worse = true; ds.worse++; dirty = true; on("worse", p); });
  };
  let sasT = 0, retour = 0;      // deux équipages ne partent pas au même instant, l'un dans l'autre
  function* ambulance(ev) {
    const p = patient(ev.i, { known: true, amb: true, st: "amb", at: H.west.amb }), C = { pro: true, id: ++aid, at: H.west.amb, h: 0, rider: null, crew: ev.i.grav === 4 ? "smur" : ev.burst || ev.i.seed % 2 < 1 ? "vsav" : "ambulance" }; ds.arr++; carts.push(C); lieOn(p, C); p.slow = 1; p.doing = "arrive en ambulance"; on("amb", { p, C }); watch(p);
    const n = { p, kind: "box", t: now, id: ++seq, sig: signal() }; needs.push(n); allot(); let spot = null; const drive = function* (loc, v) { const d0 = Math.max(0, sasT - now); sasT = now + d0 + 1; if (d0) yield d0; mark(p); p.moving = true; const d = go(C, loc, v); p.at = loc; yield d; C.mv = null; mark(p); p.moving = false; };
    if (!n.q) { spot = H.west.corr.find((c) => !occ.get(c)) || H.west.corr[H.west.corr.length - 1]; occ.set(spot, p); p.need = "box"; p.doing = "attend une place, sur le brancard des secours"; yield* drive(spot, V.crew); if (!n.sig.on) yield n.sig; mark(p); p.need = null; if (occ.get(spot) === p) occ.delete(spot); }
    const q = (p.place = n.q); yield* drive(q.side, V.crew); p.moving = true; yield .5; mark(p); p.moving = false; C.rider = null; lieOn(p, q.cartOf); run((function* () { yield .3; const fin = now + H.length(C.at, H.west.amb) / V.crew, d1 = Math.max(0, retour + 1.2 - fin); retour = fin + d1; if (d1) yield d1; yield go(C, H.west.amb, V.crew); C.mv = null; C.gone = true; on("ambOut", C); })()); yield* care(p);
  }
  // Dans un box : l'infirmière et le médecin, dans l'ordre que l'on veut ; les examens ; la décision ; le soin ; la suite.
  function* care(p, deja = 0) {
    const i = p.info, D = DETAIL[i.motif], q = p.place; p.st = "box"; p.doing = "attend le médecin";
    if (deja) { p.seen = true; p.fl = { bilan: 1, exam: 1 }; } else if (p.grav === 4) { const [a, b] = duo("rea", p, 13 * i.fe, { place: q, sees: true, hurry: true }); yield a.sig; yield b.sig; p.stable = true; }
    else { const a = task("bilan", "ide", p, 4.5 + (i.bio ? 1.5 : 0) + (i.ecg ? 2.5 : 0), { place: q }), b = task("exam", "doc", p, [0, 7, 10, 13][Math.min(3, p.grav)] * i.fe, { place: q, sees: true }); yield a.sig; if (i.bio) p.lab = signal(), at(now + 13 * i.fr, () => { p.lab.fire(); }); yield b.sig; }
    if (p.grav === 4 && i.bio) { p.lab = signal(); at(now + 11 * i.fr, () => p.lab.fire()); }
    let read = 0; if (deja < 2) for (const k of [i.radio && "radio", i.scan && (i.irm ? "irm" : "scan")].filter(Boolean)) { yield* image(p, k); read = Math.max(read, now + { radio: 4, scan: 7, irm: 8 }[k] * i.fr); }
    if (read > now) { p.doing = "attend le compte rendu du radiologue"; yield read - now; } if (p.lab && !p.lab.on) { p.doing = "attend les résultats du laboratoire"; yield p.lab; }
    if (i.bio || i.radio || i.scan) { p.doing = "attend les résultats"; const T = task("syn", "doc", p, 4, { place: q }); yield T.sig; }
    if (!i.hosp) { const c = CARE[i.motif]; if (c[0] > 3) { p.doing = "attend ses soins"; const T = task("soin", "ide", p, Math.min(13, c[0] * .75) * Math.sqrt(i.fe), { place: q, what: c[2], after: true }); yield T.sig; } p.done = true; p.doing = "rentre à la maison, soigné" + e(p); yield 1.2; p.cart.rider = null; p.cart = null; quit(p, "home"); p.st = "out"; p.at = q.pat; free(q); return yield* leave(p); }
    if (i.surg) {
      p.doing = "attend le bloc opératoire"; const b = yield* claim(p, "bloc"); yield* carry(p, b); p.st = "bloc"; const [x, y] = duo("bloc", p, 24 * i.fe, { place: b }); yield x.sig; yield y.sig; const rv = yield* claim(p, "reveil"); yield* carry(p, rv, true); free(b); p.doing = "se réveille doucement"; p.act++; yield 14; mark(p); p.act--; const l = yield* claim(p, "lit", i.ward); yield* carry(p, l, true); free(rv); yield* settle(p, l); return;
    }
    p.doing = "attend un lit"; const l = yield* claim(p, "lit", i.ward); yield* carry(p, l); yield* settle(p, l);
  }
  function* settle(p, l) { p.st = "lit"; p.doing = "s'installe dans sa chambre"; const T = task("lit", "ide", p, 4, { place: l }); yield T.sig; p.done = true; p.inn = true; p.doing = "se repose"; quit(p, "lit"); }
  const duo = (kind, p, dur, o) => { const a = task(kind, "doc", p, dur, o), b = task(kind, "ide", p, dur, { ...o }); a.mate = b; b.mate = a; return [a, b]; };
  function* image(p, k) {
     p.doing = { radio: "attend que la radio se libère", scan: "attend que le scanner se libère", irm: "attend que l'IRM se libère" }[k]; const im = yield* claim(p, k); p.doing = "attend de partir " + { radio: "à la radio", scan: "au scanner", irm: "à l'IRM" }[k]; const T = task("move", "br", p, 0, { place: p.place, dest: im, img: true, est: Math.round(H.length(p.place.cart, im.side) / V.cart) + 1 }); yield T.sig;
    p.act++; p.doing = "passe " + { radio: "une radio", scan: "un scanner", irm: "une IRM" }[k]; im.busy = p; p.scanT = now; p.scanM = { radio: 4, scan: 7, irm: 11 }[k]; yield p.scanM; mark(p); p.act--; p.scanM = 0; im.busy = null; p.doing = "attend qu'on vienne le rechercher".replace("le ", p.info.f ? "la " : "le ");
    const B = task("back", "br", p, 0, { place: im, dest: p.place, est: Math.round(H.length(p.place.cart, im.side) / V.cart) }); yield B.sig;
  }
  function* carry(p, q, pool = false) { p.doing = "attend un brancardier"; const T = task("move", "br", p, 0, { place: p.bed || p.place, dest: q, pool, final: true, est: Math.round(H.length((p.bed || p.place).pat, q.side || q.pat) / V.cart) + 3 }); yield T.sig; p.place = q; }

  // Ceux qui viennent pour la journée, les mamans, ceux qui sont déjà là.
  function* chair(p, k) {
    p.at = H.west.street; p.on_ = false; p.known = true; p.doing = k === "consult" ? "vient pour une consultation" : "vient pour sa séance"; yield* walk(p, H.byId.hall.spots.desk2, V.pt); ds.arr++; p.on_ = true; p.tm = p.c0 = now; p.act++; yield .8; mark(p); p.act--; let q = H.places.find((z) => z.kind === k && ready(z)); if (!q) { yield* sitDown(p); q = yield* claim(p, k); unseat(p); } else q.who = p; p.place = q; yield* step(p, q.pat); p.sit = { pos: q.sit, z: q.z, rec: q.rec };
    if (k === "consult") { const T = task("consult", "doc", p, 8 * (.8 + .4 * (p.info.seed % 1)), { place: q, sees: true }); yield T.sig; }
    else { const a = task("plug", "ide", p, 4, { place: q, what: k === "dialyse" ? "la dialyse" : "la perfusion" }); yield a.sig; p.act++; p.on = true; p.doing = k === "dialyse" ? "est en dialyse" : "reçoit sa chimiothérapie"; yield 48 + 10 * (p.info.seed % 1); mark(p); p.act--; p.on = false; const b = task("unplug", "ide", p, 3, { place: q }); yield b.sig; }
    p.done = true; quit(p, "home"); free(q); yield* leave(p);
  }
  function* birth(p) {
    p.at = H.west.street; p.on_ = false; p.known = true; p.slow = .7; p.belly = true; p.doing = "arrive pour accoucher"; yield* walk(p, H.byId.hall.spots.desk2, V.pt * .7); ds.arr++; p.on_ = true; p.tm = p.c0 = now; const q = yield* claim(p, "lit", "mater"); p.place = q; yield* step(p, q.pat); bedIn(p, q); const a = task("lit", "ide", p, 4, { place: q }); yield a.sig; p.doing = "a des contractions"; p.act++; yield 14; mark(p); p.act--; p.grav = 3; const [x, y] = duo("nais", p, 12, { place: q, sees: true, hurry: true }); yield x.sig; yield y.sig; p.belly = false; p.baby = now; p.grav = 1; on("baby", p); p.done = true; p.inn = true; p.doing = "découvre son bébé"; quit(p, "lit");
  }
  const lying = () => pts.filter((p) => p.inn && !p.gone && !p.act && !p.open && !p.moving && !p.need && !p.baby && !p.busy);
  const EV = {
    // Déjà là quand vous prenez la garde : à examiner (0), à emmener en imagerie (1), à qui rendre ses résultats (2). Et un box à refaire.
    deja: (ev) => { const p = patient(ev.i, { known: true, at: H.west.street }), q = find({ kind: "box", p }); if (!q) { pts.pop(); return; } q.who = p; p.place = q; p.at = q.pat; ds.arr++; lieOn(p, q.cartOf); if (!ev.st) watch(p); run(care(p, ev.st)); },
    sale: () => { const q = H.places.find((z) => z.kind === "box" && ready(z)); if (q) { q.dirty = true; run(cleaning(q)); } },
    walk: (ev) => run(walkin(patient(ev.i))), amb: (ev) => run(ambulance(ev)), consult: (ev) => run(chair(patient(ev.i), "consult")), dialyse: (ev) => run(chair(patient(ev.i), "dialyse")), onco: (ev) => run(chair(patient(ev.i), "onco")), birth: (ev) => run(birth(patient(ev.i))),
    bell: (ev) => { const l = lying(); if (!l.length) return; const p = l[Math.floor(ev.u * l.length)]; p.on_ = true; p.busy = true; p.tm = now; p.bell = true; run((function* () { p.doing = "a sonné"; const T = task("bell", "ide", p, 2.5, { place: p.bed }); yield T.sig; mark(p); p.on_ = false; p.bell = p.busy = false; p.doing = "se repose"; })()); },
    arret: (ev) => { const l = lying().filter((p) => p.bed.mod.id === "cardio" || p.bed.mod.id === "rea"), k = l.length ? l : lying(); if (!k.length) return; const p = k[Math.floor(ev.u * k.length)]; p.on_ = true; p.busy = true; p.tm = now; p.grav = 4; p.info = { ...p.info, grav: 4, out_: true }; p.cardiac = true; on("arret", p); run((function* () { p.doing = "fait un arrêt cardiaque"; const [a, b] = duo("arret", p, 9, { place: p.bed, hurry: true, sees: true }); let tard = false; at(now + 6, () => { if (a.start.on) return; tard = true; a.dur = b.dur = 13; a.est = b.est = 13; ds.late++; p.late = true; on("late", p); }); yield a.sig; yield b.sig;
      // Pris trop tard : il faut le surveiller de près. Un transfert, un brancardier, un lit de réanimation.
      if (tard && p.bed.ward !== "rea") { p.cardiac = false; p.doing = "attend un lit de réanimation"; const old = p.bed, l = H.places.find((q) => q.ward === "rea" && ready(q)); if (l) { l.who = p; mark(p); yield* carry(p, l, true); free(old); } }
      mark(p); p.on_ = false; p.busy = false; p.cardiac = false; p.grav = 2; p.doing = "est stabilisé" + e(p); })()); },
    sortie: (ev) => { const l = lying().filter((p) => p.old); if (!l.length) return; const p = l[Math.floor(ev.u * l.length)], q = p.bed; p.busy = true; run((function* () { p.doing = "rentre à la maison"; yield 2; p.lie = false; p.bed = null; p.at = q.pat; p.inn = false; free(q); yield* leave(p); })()); },
    kine: (ev) => { const q = H.of("kine")[0], l = lying().filter((p) => p.old); if (!l.length || q.who) return; const p = l[Math.floor(ev.u * l.length)], b = p.bed; p.busy = true; p.on_ = true; p.tm = now; q.who = p; run((function* () { p.doing = "attend de partir en rééducation"; const T = task("kine", "br", p, 0, { place: b, dest: q, wheel: true, est: 3 + Math.round(H.length(b.pat, q.pat) / V.cart) }); yield T.sig; p.act++; p.doing = "refait quelques pas"; yield 22; mark(p); p.act--; const B = task("back", "br", p, 0, { place: q, dest: b, wheel: true, est: 2 + Math.round(H.length(b.pat, q.pat) / V.cart) }); yield B.sig; mark(p); p.on_ = false; q.who = null; p.busy = false; p.doing = "se repose"; })()); },
    spill: (ev) => { const ms = H.mods.filter((m) => m.id !== 'sas'), m = ms[Math.floor(ev.u * ms.length)], y = m.y + 59 + 4 * (ev.v - .5), x = m.x + 8 + (m.w - 16) * ev.v, s = { id: ++aid, x, y, what: ev.what, r: 2.6 + 1.6 * ev.v, seed: ev.u * 99, t0: now }; spills.push(s); run((function* () { s.T = task("spill", "ash", null, 3, { spill: s, loc: H.at(m.node, -Math.PI / 2, [x + .5, y + 6.2]) }); yield s.T.sig; s.done = now; yield 8; spills.splice(spills.indexOf(s), 1); })()); },
    panne: (ev) => { down[ev.mod] = now + ev.m; on("panne", { mod: H.byId[ev.mod], on: true }); at(now + ev.m, () => { on("panne", { mod: H.byId[ev.mod], on: false }); allot(); }); },
  };

  /* ---------- L'équipe ---------- */
  const homes = { doc: "poste", ide: "poste", br: "logis", ash: "logis" }, homeOf = (s) => { const l = H.byId[homes[s.role]].spots.home; return l[s.hi % l.length]; };
  const locFor = (T) => (T.loc ? T.loc : T.kind === "arret" ? (T.role === "doc" ? T.place.ide : T.place.doc) : T.kind === "tri" ? null : T.kind === "clean" ? T.place.foot || T.place.pat : T.role === "doc" ? T.place.doc : T.role === "br" ? (T.place.cart && !T.wheel && T.p?.cart ? plc(T.kind === "back" ? T.place.side : T.place.cart) : T.place.side ? T.place.pat : T.place.chair || T.place.pat) : T.place.ide || T.place.pat);
  /** Où l'on ira pour cette tâche : sert à estimer le trajet, pour le joueur comme pour Pouls. */
  const target = (T) => locFor(T) || H.of("tri")[0].ide;
  const next = (s) => {
    if (s.cur) return; const T = s.queue.shift();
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
      const q = T.place; if (!q.cartOf && q.cart && !q.fixed) { let d; while (!(d = dockCart(q.cart))) { if (q.soon || q.cartOf) break; const f = signal(); waitCart.push(f); seg(s, "wait", T); yield f; } if (d) { const c = d.cartOf; c.took = true; d.cartOf = null; yield* walk(s, plc(d.cart), v); begin(T, s); yield* push(s, c, q.cart); q.cartOf = c; q.soon = false; } }
      yield* walk(s, q.pat || loc, v); begin(T, s); T.phase = "wipe"; yield T.dur * .45; if (q.foot) { yield* walk(s, q.foot, v); T.phase = "mop"; } yield T.dur * .55; return end(s, T);
    }
    // Le médicament se prend à la pharmacie, sur le chemin.
    yield* walk(s, loc, v);
    if (T.mate) { T.here.fire(); if (!T.mate.here.on) { seg(s, "wait", T); T.state = "wait"; dirty = true; yield T.mate.here; } }
    begin(T, s); if (p) p.doing = null; yield T.dur; end(s, T);
  }
  function* push(s, c, loc) { s.pushing = c; c.pusher = s; const d = go(c, loc, V.cart); yield d; c.mv = null; s.pushing = null; c.pusher = null; s.at = plc(loc); s.mv = null; }
  function* porter(s, T) {
    const p = T.p, q = T.dest; let c;
    if (T.wheel) { yield* walk(s, T.place.pat, V.br); begin(T, s); yield 1; mark(p); p.moving = true; const W = { wheel: true, id: ++aid, at: T.place.chair || T.place.pat, h: Math.PI / 2, rider: p }; carts.push(W); p.lie = false; p.sit = null; p.bed = null; p.cart = W; s.pushing = W; W.pusher = s; const to = q.chair || q.pat; yield go(W, to, V.cart); W.mv = null; s.pushing = null; s.at = to; p.at = q.pat; yield .5; carts.splice(carts.indexOf(W), 1); p.cart = null; if (q.fixed) bedIn(p, q); else p.sit = { pos: q.sit, z: q.z }; mark(p); p.moving = false; return end(s, T); }
    if (T.pool) { let d; while (!(d = dockCart(T.place.pat))) { const f = signal(); waitCart.push(f); yield f; } c = d.cartOf; d.cartOf = null; yield* walk(s, plc(d.cart), V.br); yield* push(s, c, T.place.side); begin(T, s); yield .5; lieOn(p, c); p.bed = null; s.at = plc(T.place.side); }
    else { c = p.cart; yield* walk(s, plc(T.kind === "back" ? T.place.side : T.place.cart), V.br); begin(T, s); yield .4; if (T.kind === "back") lieOn(p, c); }
    const from = p.place; if (T.final && !T.pool) { from.cartOf = null; }
    if (T.kind === "back") { const g = push(s, c, q.cart); yield .3; free(T.place, false); yield* g; p.at = q.pat; return end(s, T); }
    yield* push(s, c, q.side); yield .5; c.rider = null; if (T.img) { p.cart = c; p.bed = q; p.lie = true; return end(s, T); }
    bedIn(p, q); if (!T.pool && from && (from.kind === "box" || from.kind === "sauv")) free(from);
    // Le patient est arrivé : lui n'attend plus. Reste à ranger le brancard.
    mark(p); T.state = "done"; p.act--; p.acts = null; { const i = open.indexOf(T); if (i >= 0) open.splice(i, 1); } done.push(T); ds.acts++; T.t2 = now; T.sig.fire(); const sl = slotFor(q.side); if (sl) { T.tail = true; yield* push(s, c, sl.cart); sl.soon = false; sl.cartOf = c; c.took = false; if (sl.kind !== "dock") allot(); else cartIn(); } s.cur = null; next(s);
  }

  /* ---------- Les ordres ---------- */
  const freeOf = (s) => !s.cur && !s.queue.length;
  // Un soin que l'on peut laisser en plan pour une urgence vitale : il sera à recommencer.
  const SEUL = ["bilan", "exam", "syn", "soin", "lit", "bell", "consult", "plug", "unplug"], coupable = (s) => !!s.cur && s.cur.state === "doing" && !s.pushing && !s.cur.hurry && SEUL.includes(s.cur.kind);
  const laisser = (s) => { const T = s.cur, p = T.p; s.job.dead = true; s.cur = null; mark(p); p.act--; if (p.acts === T) p.acts = null; p.open++; T.state = "open"; T.by = null; T.coupe = (T.coupe || 0) + 1; seg(s, "idle"); on("coupe", T); };
  const assign = (T, s, { front = false, by = "joueur", coupe = false } = {}) => {
    if (!T || T.role !== s.role || ["doing", "done", "gone", "called", "wait"].includes(T.state)) return false; if (T.by === s) return false; const x = coupe && coupable(s) && T !== s.cur; if (x) { laisser(s); front = true; }
    if (T.by) release(T); T.by = s; if (T.state === "open") T.state = "queued"; if (front) s.queue.unshift(T); else s.queue.push(T); cmds.push({ t: now, k: "a", key: T.key, s: s.id, front, by, coupe: x, T, S: s }); if (!s.cur) { if (s.job) s.job.dead = true; cut(s); next(s); } dirty = true; return true;
  };
  const release = (T) => { const s = T.by; if (!s) return; T.by = null; if (s.cur === T) { if (T.state !== "go") return; s.job.dead = true; cut(s); s.cur = null; seg(s, "idle"); T.state = "open"; at(now, () => next(s)); } else { s.queue = s.queue.filter((q) => q !== T); T.state = "open"; } };
  const drop = (T) => { if (!T.by || (T.state !== "go" && T.state !== "queued") || (T.by.pushing)) return false; if (T.state === "go" && T.role === "br" && T.pool) return false; release(T); cmds.push({ t: now, k: "d", key: T.key }); dirty = true; return true; };
  /** Minutes avant que s soit libre, et d'où il partirait. */
  const avail = (s) => { let t = 0, loc = s.at; const rest = (T, first) => { const L = target(T); if (first) { if (T.state === "doing") { t = Math.max(.3, T.t1 + (T.est || T.dur) - now); if (T.role === "br") { t = Math.max(.5, (s.pushing?.mv?.t1 ?? now + 1) - now) + 1; loc = T.dest.side || T.dest.pat; return; } } else t = Math.max(0, (s.mv?.t1 ?? now) - now) + T.est; } else t += H.length(loc, L) / V[s.role] + T.est; loc = T.role === "br" ? T.dest.side || T.dest.pat : L; }; if (s.cur) rest(s.cur, true); for (const T of s.queue) rest(T, false); return { t, loc }; };
  /** Où est quelqu'un, là, tout de suite : un lieu d'où partir. */
  const pos = (a) => { if (!a.mv) return a.at; const o = { at: a.at, mv: a.mv }; cut(o); return o.at; };
  const travel = (loc, T) => { const L = target(T); return H.length(loc, L) / (T.hurry ? V.run : V[T.role]) + (T.pool ? 3 : 0); };

  /* ---------- Le départ ---------- */
  for (const q of H.places) { q.who = null; q.dirty = false; q.cartOf = null; q.busy = null; q.soon = false; if (q.kind === "box" || q.kind === "sauv" || q.kind === "dock") { const c = { id: ++aid, at: q.cart, h: q.h, rider: null }; carts.push(c); q.cartOf = c; } }
  { const cnt = {}; for (const [k, o] of garde.staff.entries()) { const s = { ...o, id: k, staff: true, queue: [], cur: null, log: [], mv: null, pushing: null, home: true }; const g = homes[s.role]; s.hi = cnt[g] = (cnt[g] ?? -1) + 1; s.at = homeOf(s); staff.push(s); seg(s, "idle"); } }
  { const beds = H.places.filter((q) => q.ward && q.ward !== "mater" && q.ward !== "pedia"), pd = H.places.filter((q) => q.ward === "pedia"); let k = 0; for (const [j, q] of beds.entries()) if (garde.inn[j].u < .62) { const p = patient(garde.inn[j].i, { known: true, old: true, inn: true, on_: false, st: "lit", place: q, doing: "se repose", at: q.pat, slow: .8 }); q.who = p; bedIn(p, q); k++; } const j = beds.length, kid = patient({ ...garde.inn[j].i, age: 7, nom: garde.inn[j].i.f ? "Rose" : "Sami" }, { known: true, old: true, inn: true, on_: false, st: "lit", place: pd[0], doing: "se repose", at: pd[0].pat }); pd[0].who = kid; bedIn(kid, pd[0]); }
  for (const ev of garde.evs) at(ev.t, () => EV[ev.k](ev));

  const advance = (to) => { while (heap.length && heap[0][0] <= to) { const [t, , f] = pop(); now = Math.max(now, t); f(); if (dirty && policy && !(heap.length && heap[0][0] <= now)) { dirty = false; policy(S); } } now = Math.max(now, to); };
  const settleAll = () => { for (const p of pts) mark(p); };
  const S = {
    garde, H, staff, pts, carts, spills, open, done, cmds, ds, down, needs, assign, coupable, drop, avail, travel, pos, target, advance, freeOf, V, waiting,
    get now() { return now; }, set policy(f) { policy = f; dirty = true; if (f) f(S); }, get policy() { return policy; }, poke: () => { dirty = true; },
    task: (key) => open.find((T) => T.key === key),
    /** Où l'on en est : l'attente par patient, en minutes ; et la même, pesée par la gravité. */
    score: () => { settleAll(); let n = 0, w = 0, ww = 0; for (const p of pts) if (p.wait > 0 || (p.on_ && !p.old) || p.end) { if (!p.old) n++; w += p.wait; ww += p.ww; } return { n, wait: n ? w / n : 0, ww: n ? ww / n : 0, total: w, ...ds }; },
  };
  return S;
};

/** Donne à une garde les ordres d'une autre, jusqu'à la minute T. */
export const appliquer = (S, cmds, T) => { for (const c of cmds) { if (c.t > T) break; S.advance(c.t); const q = S.task(c.key); if (!q) continue; if (c.k === "a") S.assign(q, S.staff[c.s], { front: c.front, by: c.by, coupe: c.coupe }); else S.drop(q); } S.advance(T); };
/** Rejoue des ordres donnés ; jusqu'à T0 ceux du joueur, ensuite Pouls (ou personne). */
export const rejouer = (garde, H, cmds, { until = DUREE, T0 = Infinity, policy = null, auto = null } = {}) => {
  const S = createSim(garde, H); if (auto) S.policy = auto;
  appliquer(S, cmds, Math.min(T0, until)); if (T0 < until) S.policy = policy; S.advance(until); return S;
};
