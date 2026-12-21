// La vie du service. Chacun suit son propre scénario, écrit comme une suite d'actions (une fonction génératrice) :
// « va au guichet, parle deux minutes, va t'asseoir, attends qu'on t'appelle ». Personne ne reste planté : qui n'a rien à
// faire a une occupation, un endroit où l'avoir, et une raison (a.doing) que la fiche affiche.
//
// Le temps : t en secondes de jeu, clock en minutes d'horloge. Les distances et la vitesse de marche sont vraies (une unité
// vaut 10 cm). En temps réel, une seconde vaut une seconde. En accéléré, les gestes vont RATE fois plus vite que la marche ;
// le retard pris en marchant (debt) est rendu sur le geste suivant, pour que la journée d'un soignant reste juste.
import { P, MOTIFS, AVP, CARE, SCHED, hourOf, draw as trace, victims, areaOf, tests, bedsAt } from "./engine.js";
import { dayOf, vitals, live, news2, DETAIL } from "./data.js";
import * as L from "./plan.js";
import { lookOf } from "./cast.js";
import { newBody } from "./anim.js";

export const RATE = { real: 1 / 60, fast: .2 };
export const PEOPLE = ["doc", "ide", "iao", "br"];
const { FL, at, end, spots } = L, S = Math.PI / 2, N = -S, E = 0, O = Math.PI;
const V = { doc: 20, ide: 21, iao: 20, as: 20, br: 21, adm: 17, manip: 18, lab: 16, ash: 14, guard: 16, amb: 20, sp: 21, smur: 25 };
const REACH = { stretcher: 13.4, stretcherPro: 13.4, wheelchair: 6.6 };
const rnd = Math.random, pick = (a) => a[Math.floor(rnd() * a.length)], dist = (ax, ay, bx, by) => Math.hypot(ax - bx, ay - by);
const wrap = (d) => Math.atan2(Math.sin(d), Math.cos(d)), ease = (u) => u * u * (3 - 2 * u), expo = (r) => -Math.log(1 - rnd()) / r;

// Ce que l'on voit d'un motif : avant les soins, après. walk : sa démarche ; hold : ce qu'il se tient ; chair : il ne peut pas marcher.
export const SIGNS = {
  0: { walk: "limp", iao: ["ice"], after: ["splint", "crutches"], out: "crutch" }, 1: { hold: "hand", add: ["rag"], after: ["bandHand"] }, 2: { hold: "belly", hurt: 1 }, 3: { hold: "chest" }, 4: { add: ["bandHead"], after: ["bandHead", "bandKnee", "cane"] },
  5: { add: [], iao: ["mask"], cough: 1 }, 6: { hold: "head" }, 7: { hold: "chest", chair: 1, iao: ["oxygen"], cough: 1 }, 8: { hold: "head", iao: ["bandHead"], after: ["bandHead"] }, 9: { hold: "arm", iao: ["sling"], after: ["castArm", "sling"], outHold: "sling" },
  10: { hold: "belly", hurt: 1, pace: 1 }, 11: { hold: "head" }, 12: { add: ["scarf"], cough: 1 }, 13: { sleepy: 1 }, 14: { sleepy: 1 }, 15: { out_: 1 }, 16: { hold: "back" }, 17: { hold: "hand", add: ["rag"], after: ["bandHand"] },
  18: { walk: "limp", chair: 1, iao: ["splint"], after: ["castLeg", "crutches"], out: "crutch" }, 19: { add: ["collar"], hurt: 1, after: ["bandHead", "castArm", "sling"], outHold: "sling" },
  20: { hold: "belly", hurt: 1 }, 21: { pace: 1 }, 22: { chair: 1, sleepy: 1 }, 23: { hold: "chest", cough: 1 }, 24: { hold: "belly", pace: 1 }, 25: { hold: "chest" },
};

export const createSim = ({ toast = () => {}, sched: sched0 } = {}) => {
  let MIN = RATE.fast, t = 0, clock = 16 * 60, seq = 0, sched = sched0 || SCHED(), waits = [], log = [], waitAvg = 30, aval = 1, evs = [], day = -1, relT = [], ds, calling = null, shiftH = -1;
  const folk = [], carts = [], vehs = [], props = [], tasks = [], rolled = new Set(), meter = {};
  const triQ = [], deskQ = [], askQ = [], avalQ = [], ambQ = [], handQ = [], fetchQ = [];
  let nextArrival = clock, nextAmb = clock, nextCar = 0, nextWalker = 0;
  const min = (m) => ({ m }), note = (k, m) => { const e = meter[k] || (meter[k] = { n: 0, s: 0 }); e.n++; e.s += m; };
  const newDay = () => ({ from: clock, arr: 0, seen: 0, w: 0, psa: 0, hosp: 0, uhcd: 0, home: 0, worst: 0, worstH: 0, cost: 0, reo: 0, late: 0 }); ds = newDay();

  /* ---------- Les scénarios ----------
     Un scénario rend (yield) soit une durée en secondes, soit une durée en minutes d'horloge (min), soit une condition. */
  const run = (g) => { const k = { g, w: null, done: false }; tasks.push(k); return k; };
  const until = (cond, s = Infinity) => { const T = t + s; return () => t >= T || cond(); };
  const stepTask = (k) => { for (let i = 0; i < 8; i++) { if (k.w !== null && (typeof k.w === "number" ? t < k.w : !k.w())) return; const r = k.g.next(); if (r.done) { k.done = true; return; } const v = r.value; if (v?.m != null) { const c = clock + v.m; k.w = () => clock >= c; } else k.w = typeof v === "number" ? t + v : v; } };

  /* ---------- Les gens ---------- */
  const person = (o) => {
    const a = { kind: "p", id: ++seq, x: 0, y: 0, z: 0, h: S, face: null, path: [], v: 16, pose: "idle", walk: "walk", held: null, add: [], gown: false, doing: "prend ses consignes", bubble: null, alpha: 1, fade: 1, seed: rnd(), lane: 3.2 + 2.4 * rnd(), body: newBody(), pushing: null, on: null, at: null, out: 0, ...o };
    folk.push(a); return a;
  };
  const put = (a, loc) => { const [x, y] = end(loc); a.x = x; a.y = y; a.at = loc; if (loc.h != null) a.h = a.face = loc.h; };
  const kill = (a) => { a.dead = true; const i = folk.indexOf(a); if (i >= 0) folk.splice(i, 1); };
  const say = (a, text, s = 2.6, kind = "") => { a.bubble = { text, until: t + s, kind }; };
  // D'un lieu à un autre : on ressort de la pièce, on suit les couloirs en tenant son côté, on entre.
  const route = (a, b, lane = 0) => {
    if (a === b) return [[...end(b)]];
    let out = a.in.slice(0, -1), inn = b.in;
    if (a.n === b.n) { let i = 0; while (i < out.length && i < inn.length - 1 && out[i][0] === inn[i][0] && out[i][1] === inn[i][1]) i++; if (i > 0) return [...out.slice(i - 1).reverse(), ...inn.slice(i)].map((q) => [...q]); }
    const hall = []; for (let id = a.n, g = 0; id && g < 60; g++) { hall.push(id); if (id === b.n) break; id = L.next[id][b.n]; }
    out = out.slice().reverse();
    const pts = [...out, ...hall.map((id) => [...L.nodes[id], id]), ...inn];
    return pts.map((q, i) => {
      if (!q[2] || !lane || !L.wide.has(q[2])) return [q[0], q[1]];
      const p = pts[i - 1] || q, n = pts[i + 1] || q, d = Math.hypot(n[0] - p[0], n[1] - p[1]) || 1; return [q[0] - (n[1] - p[1]) / d * lane, q[1] + (n[0] - p[0]) / d * lane];
    });
  };
  const plen = (x, y, path) => { let d = 0; for (const [px, py] of path) { d += Math.hypot(px - x, py - y); x = px; y = py; } return d; };
  function* go(a, loc, hurry = 0) {
    a.face = null; a.hurry = hurry; a.path = route(a.at, loc, a.lane); if (hurry) a.lane = 3; const c = clock, d = plen(a.x, a.y, a.path);
    yield () => !a.path.length; owe(a, clock - c - d / a.v / 60); a.hurry = 0; a.at = loc; if (loc.h != null) a.face = loc.h;
  }
  function* glide(a, x, y, h, s = .5) { const x0 = a.x, y0 = a.y, h0 = a.h, dh = wrap(h - h0), T0 = t; a.face = null; a.gliding = true; while (t < T0 + s) { const u = ease((t - T0) / s); a.x = x0 + (x - x0) * u; a.y = y0 + (y - y0) * u; a.h = h0 + dh * u; yield 0; } a.x = x; a.y = y; a.h = a.face = h; a.gliding = false; }
  function* sitAt(a, [x, y], h, z = 4.5, pose = "sit") { a.seatZ = z; a.sitting = true; a.pose = pose; yield* glide(a, x, y, h, .5); }
  function* standUp(a) { if (!a.sitting) return; a.sitting = false; a.pose = "idle"; const [x, y] = end(a.at); yield* glide(a, x, y, a.h, .45); }
  // Le retard dû à l'horloge accélérée, et le geste qui le rattrape : m minutes, moins ce que la marche a déjà pris.
  const owe = (a, m) => { a.debt = Math.min(15, (a.debt || 0) + Math.max(0, m)); };
  const due = (a, m) => { const w = Math.max(m * .4, m - (a.debt || 0)); a.debt = Math.max(0, (a.debt || 0) - (m - w)); return w; };
  // Un geste long : m minutes d'horloge, pendant lesquelles on enchaîne des poses. acts : [pose, accessoires, ce qu'on fait].
  function* work(a, m, acts, p = null) { const c = clock + m; for (let i = 0; clock < c; i++) { const [ps, add = [], doing] = acts[i % acts.length]; a.pose = ps; a.add = add; if (doing) a.doing = doing; if (p && i && rnd() < .18) say(p, pick(["Aïe", "D'accord", "Oui", "Depuis ce matin", "Un peu"]), 2); yield until(() => clock >= c, 5 + 4 * rnd()); } }
  const prog = (p, m) => { p.prog = { c: clock, m }; };
  const lookAt = (a, b) => { a.face = Math.atan2(b.y - a.y, b.x - a.x); };
  const near = (a, x, y, d) => dist(a.x, a.y, x, y) < d;

  /* ---------- Ce qui roule ----------
     Un brancard se pousse toujours du côté de la tête, les pieds du patient devant ; il entre dans un box en marche arrière. */
  const cart = (model, loc, home) => { const [x, y] = end(loc), G = { kind: "cart", model, id: ++seq, x, y, h: loc.h ?? 0, want: null, segs: [], at: loc, home, rider: null, pusher: null, wd: 0, vel: 0, alpha: 1, back: .5, dirty: false }; carts.push(G); return G; };
  const dropCart = (G) => { const i = carts.indexOf(G); if (i >= 0) carts.splice(i, 1); };
  // Là où se tient celui qui pousse, et comment on y va sans traverser le brancard.
  const handle = (G) => {
    const r = REACH[G.model], c = Math.cos(G.h), n = Math.sin(G.h), hx = G.x - c * r, hy = G.y - n * r, pre = G.at.in.slice(0, -1), last = pre[pre.length - 1] || L.nodes[G.at.n];
    if (dist(last[0], last[1], hx, hy) < dist(last[0], last[1], G.x, G.y)) return { n: G.at.n, h: G.h, in: [...pre, [hx, hy]] };
    const s = n > .5 ? 1 : -1, px = n * s * 7, py = -c * s * 7, w = G.model === "wheelchair" ? .5 : 1; return { n: G.at.n, h: G.h, in: [...pre, [G.x + c * 10 * w + px, G.y + n * 10 * w + py], [G.x - c * 10 * w + px, G.y - n * 10 * w + py], [hx, hy]] };
  };
  function* grab(a, G, hurry) { yield* go(a, handle(G), hurry); G.pusher = a; a.pushing = G; }
  const letGo = (a) => { const G = a.pushing; if (!G) return; G.pusher = null; a.pushing = null; a.at = handle(G); a.face = G.h; };
  function* drive(G, loc, hurry = 0) {
    const pts = route(G.at, loc, 1.5), nOut = G.at.in.length > 1 ? G.at.in.length - 1 : 0, nIn = loc.in.length, chair = G.model === "wheelchair";
    const f = pts[0] || end(loc), revOut = !chair && Math.cos(G.h) * (f[0] - G.x) + Math.sin(G.h) * (f[1] - G.y) < -1;
    const z = pts[pts.length - 1], y = pts[pts.length - 2] || [G.x, G.y], revIn = !chair && loc.h != null && Math.cos(loc.h) * (z[0] - y[0]) + Math.sin(loc.h) * (z[1] - y[1]) < -.5;
    G.segs = pts.map(([px, py], i) => ({ x: px, y: py, rev: i >= pts.length - nIn ? revIn : i <= nOut ? revOut : false })); G.v = hurry ? 27 : 17; G.want = null;
    const c = clock, d = plen(G.x, G.y, pts); yield () => !G.segs.length; if (G.pusher) owe(G.pusher, clock - c - d / G.v / 60); if (loc.h != null) { G.want = loc.h; yield until(() => Math.abs(wrap(G.h - loc.h)) < .03, 3); G.h = loc.h; } G.want = null; G.at = loc;
  }
  const stepCart = (G, dt) => {
    let want = G.h, stop = false;
    if (G.segs.length) {
      const s0 = G.segs[0]; let x = G.x, y = G.y, rem = s0.rev ? 5 : 8, lx = x, ly = y;   // on vise un peu plus loin : les virages s'arrondissent
      for (const s of G.segs) { if (s.rev !== s0.rev) break; const d = Math.hypot(s.x - x, s.y - y); if (d >= rem) { lx = x + (s.x - x) / d * rem; ly = y + (s.y - y) / d * rem; rem = 0; break; } rem -= d; x = lx = s.x; y = ly = s.y; }
      if (Math.hypot(lx - G.x, ly - G.y) > .5) want = Math.atan2(ly - G.y, lx - G.x) + (s0.rev ? Math.PI : 0);
      stop = Math.abs(wrap(want - G.h)) > .75;
    } else if (G.want != null) want = G.want;
    const d = wrap(want - G.h), tr = Math.min(Math.abs(d), 2.5 * dt); G.h += Math.sign(d) * tr;
    G.vel += ((G.segs.length && !stop ? G.v * (1 - .5 * Math.min(1, Math.abs(d) / .7)) : 0) - G.vel) * Math.min(1, 6 * dt);
    let s = G.segs.length && !stop ? Math.max(4, G.vel) * dt : 0; G.wd += s * (G.segs[0]?.rev ? -1 : 1);
    while (s > 0 && G.segs.length) { const q = G.segs[0], dx = q.x - G.x, dy = q.y - G.y, dd = Math.hypot(dx, dy); if (dd <= s) { G.x = q.x; G.y = q.y; G.segs.shift(); s -= dd; } else { G.x += dx / dd * s; G.y += dy / dd * s; s = 0; } }
    const c = Math.cos(G.h), n = Math.sin(G.h);
    if (G.pusher) { const a = G.pusher, r = REACH[G.model]; a.x = G.x - c * r; a.y = G.y - n * r; a.h = G.h; a.back = G.segs[0]?.rev; }
    if (G.rider) seat(G.rider, G);
  };
  const seat = (p, G) => { const c = Math.cos(G.h), n = Math.sin(G.h); if (G.model === "wheelchair") { p.x = G.x - c * .4; p.y = G.y - n * .4; } else { p.x = G.x + c * .6; p.y = G.y + n * .6; } p.h = G.h; p.z = G.z || 0; };
  const bedPose = (p, G) => { p.on = G; G.rider = p; p.lying = G.model !== "wheelchair"; p.sitting = false; p.bedZ = 6.6; p.seatZ = 4.7; p.pose = p.lying ? "lie" : p.sg.chair && p.sg.out ? "rideLeg" : "ride"; };
  const ride = (G, p) => { bedPose(p, G); seat(p, G); };
  // Changer de support, porté à plusieurs : d'un brancard à un autre, à une table, à un lit.
  function* shiftTo(p, x, y, h, bedZ, s = 1.1) { const G = p.on; if (G) G.rider = null; p.on = null; const z0 = p.bedZ, T0 = t; const k = run(glide(p, x, y, h, s)); while (!k.done) { const u = Math.min(1, (t - T0) / s); p.bedZ = z0 + (bedZ - z0) * u + 1.2 * Math.sin(Math.PI * u); yield 0; } p.bedZ = bedZ; p.face = h; }
  function* toCart(p, G, s = 1.1) { const c = Math.cos(G.h), n = Math.sin(G.h); yield* shiftTo(p, G.x + c * .6, G.y + n * .6, G.h, 6.6, s); ride(G, p); }
  // Monter sur le brancard depuis le bord : s'asseoir, pivoter, s'allonger ; et l'inverse.
  function* climb(p, G, x = G.x, y = G.y, h = G.h, bedZ = 6.6) {
    p.pose = "sit"; p.seatZ = bedZ + .2; const side = Math.sign(p.x - x) || 1; yield* glide(p, x + side * 1.6, y + 3, side > 0 ? E : O, .6); yield .5;
    p.pose = "lie"; p.lying = true; p.bedZ = bedZ; yield* glide(p, x + Math.cos(h) * .6, y + Math.sin(h) * .6, h, .8); if (G) ride(G, p);
  }
  function* getDown(p, loc) {
    const G = p.on, [x, y] = end(loc), cx = p.x, bz = p.bedZ; if (G) G.rider = null; p.on = null; const side = Math.sign(x - cx) || 1; p.seatZ = bz + .2; p.lying = false; p.pose = "sit";
    yield* glide(p, cx + side * 1.8, p.y + 1, side > 0 ? E : O, .8); yield .7; p.pose = "idle"; yield* glide(p, x, y, side > 0 ? E : O, .5); p.at = loc; p.z = 0;
  }

  /* ---------- L'équipe ---------- */
  const homes = { doc: spots.poste, ide: spots.poste, br: spots.lean, iao: [spots.iaoDesk], as: spots.poste };
  const staff = (role, loc, o = {}) => { const f = rnd() < ({ br: .3, guard: .15, sp: .3, amb: .4 }[role] ?? .62), a = person({ role, v: V[role], look: lookOf(seq + rnd() * 50, { role, f }), f, ...o }); put(a, loc); return a; };
  const take = (list) => { const free = list.filter((s) => !s.by); return free.length ? pick(free) : null; };
  function* occupy(a, s, act) { s.by = a; try { yield* go(a, s); yield* act; } finally { s.by = null; } }
  // Une occupation, coupée net dès qu'un travail se présente.
  function* pass(a, pose, doing, s, add = [], held = null) { a.pose = pose; a.doing = doing; a.add = add; a.held = held; yield until(() => a.wanted?.() || a.leaving, s); a.add = []; a.held = null; a.pose = "idle"; }
  const chat = (a) => folk.find((b) => b !== a && b.role && b.role !== "guard" && !b.path.length && !b.pushing && near(b, a.x, a.y, 14) && b.pose !== "exam");
  function* idleAct(a) {
    a.debt = 0;
    const r = rnd(), typing = () => { const s = take(spots.poste); return s ? occupy(a, s, pass(a, "type", a.role === "doc" ? "écrit ses comptes rendus" : "note ses soins dans le dossier", 9 + 8 * rnd())) : pass(a, "write", "relit ses notes", 5, ["clipboard"]); };
    if (a.role === "iao") {
      if (r < .5 && triQ.length + folk.filter((p) => p.st === "wait").length) {   // le tour de la salle : revoir ceux qui attendent
        const w = pick(folk.filter((p) => p.pt && p.seat?.loc && (p.st === "wait" || p.st === "triQ") && p.sitting)); if (w) { a.doing = "fait le tour de la salle d'attente"; const loc = at(w.seat.loc.n, N, ...w.seat.loc.in.slice(0, -1), [w.seat.pos[0], w.seat.pos[1] + 7.4]); yield* go(a, loc); lookAt(a, w); say(a, "Ça va ?", 2); yield* pass(a, "exam", "surveille " + who(w), 4); say(w, pick(["Un peu mieux", "J'ai mal", "Ça va, merci", "C'est long…"]), 2); yield 1.5; return; }
      }
      yield* go(a, spots.iaoDesk); return yield* pass(a, "type", "prépare les dossiers du tri", 7);
    }
    if (a.role === "doc") {
      if (r < .55) return yield* typing();
      if (r < .72) { const s = take(spots.pause); if (s) return yield* occupy(a, s, pass(a, "drink", "souffle deux minutes, un café à la main", 10, ["cup"])); }
      if (r < .86) { a.doing = "regarde une radio"; yield* go(a, spots.radioIn); return yield* pass(a, "look", "regarde une radio au négatoscope", 6, ["xray"]); }
      const s = take(spots.poste); return s ? yield* occupy(a, s, pass(a, "phoneCall", "appelle les étages pour trouver un lit", 9, ["phone"])) : yield* typing();
    }
    if (a.role === "ide") {
      const w = folk.filter((p) => p.pt && p.inBed && p.place?.ide && !p.ideOn && !p.docOn);
      if (r < .4 && w.length) { const p = pick(w); p.ideOn = a; a.doing = "vérifie la perfusion de " + who(p); yield* go(a, p.place.ide); if (p.inBed) { yield* pass(a, rnd() < .5 ? "drip" : "write", a.doing, 5, ["clipboard"]); if (rnd() < .5) p.drip = true; } p.ideOn = null; return; }
      if (r < .65 && !spots.pharma.by) return yield* occupy(a, spots.pharma, pass(a, "care", "prépare un plateau de soins", 6));
      return yield* typing();
    }
    if (a.role === "br") {
      const G = carts.find((c) => c.model === "wheelchair" && !c.pusher && !c.rider && c.at !== c.home && !c.kept);
      if (G) { G.kept = a; a.doing = "ramène un fauteuil à sa place"; yield* grab(a, G); yield* drive(G, G.home); letGo(a); G.kept = null; return; }
      if (r < .3) { const s = take(spots.pause); if (s) return yield* occupy(a, s, pass(a, "drink", "prend un café en salle de pause", 12, ["cup"])); }
      if (r < .45 && !spots.board.by) return yield* occupy(a, spots.board, pass(a, "read", "regarde le tableau des transports", 5));
      const s = take(spots.lean); if (s) return yield* occupy(a, s, (function* () { const b = chat(a); if (b) lookAt(a, b); yield* pass(a, b ? "talk" : "read", b ? "discute au poste en attendant un transport" : "guette le prochain transport sur son téléphone", 9, b ? [] : ["phone"]); })());
      return yield* pass(a, "cross", "attend un transport", 4);
    }
    // L'aide-soignant : une couverture, un verre d'eau, un mot à ceux qui attendent couchés.
    const lying = folk.filter((p) => p.pt && p.slot && p.st === "wait" && !p.fetch && !p.warm);
    if (lying.length && r < .7) { const p = lying[0]; p.warm = true; a.doing = "apporte une couverture à " + who(p); yield* go(a, spots.linen); yield 1.5; a.add = ["rag"]; a.held = "tray"; if (p.slot) { yield* go(a, p.slot.ide); a.held = null; a.add = []; if (p.slot) { lookAt(a, p); yield* pass(a, "care", a.doing, 3); p.cover = true; say(p, "Merci !", 2); } } return; }
    if (r < .8) { a.doing = "range le linge propre"; yield* go(a, spots.linen); return yield* pass(a, "care", a.doing, 7); }
    return yield* typing();
  }
  function* staffLife(a, job) {
    a.wanted = () => a.busy ? false : !!job(a, true);
    for (;;) {
      if (a.leaving) { a.doing = "a fini sa garde, rentre chez lui".replace("lui", a.f ? "elle" : "lui"); a.add = a.f ? ["bag"] : []; a.held = "bag"; yield* go(a, L.staffDoor); a.fading = t; yield .6; kill(a); return; }
      const g = job(a, false); if (g) { a.busy = true; a.add = []; a.held = null; a.pose = "idle"; yield* g; a.busy = false; a.jobEnd = 0; a.add = []; a.held = null; a.pose = "idle"; } else { yield* idleAct(a); yield .1; }
    }
  }
  const hire = (role, home) => { const s = home ? (role === "iao" ? spots.iaoDesk : take(homes[role]) || homes[role][0]) : L.staffDoor, a = staff(role, s, home ? {} : { fadeIn: t }); if (!home) a.doing = "prend son service"; run(staffLife(a, JOBS[role])); return a; };
  const staffing = () => {
    const h = hourOf(clock);
    // La relève : à l'heure dite, l'équipe suivante arrive ; chacun finit ce qu'il a commencé, transmet, puis s'en va.
    if (h !== shiftH) { const first = shiftH < 0; shiftH = h; if (!first) for (const role of h === 7 || h === 19 ? ["ide", "iao", "br"] : h === 8 || h === 20 ? ["doc"] : []) for (const a of folk) if (a.role === role && !a.crew) a.leaving = true; }
    for (const role of PEOPLE) { const on = folk.filter((a) => a.role === role && !a.leaving && !a.crew); for (let i = on.length; i < sched[role][h]; i++) hire(role, false); if (on.length > sched[role][h]) on.sort((a, b) => (a.busy ? 1 : 0) - (b.busy ? 1 : 0)).slice(0, on.length - sched[role][h]).forEach((a) => (a.leaving = true)); }
  };

  /* ---------- Les travaux ----------
     Pour chaque métier : quel est le prochain travail ? (look : juste savoir s'il y en a un) */
  const who = (p) => { const i = p.info; return i.age < 15 ? `${i.f ? "la petite" : "le petit"} ${NAMES[i.nm][i.f ? 1 : 0]}` : `${i.f ? "Mme" : "M."} ${LAST[i.nm]}`; };
  const AGE = 45, prio = (a, b) => (b.grav * AGE + clock - b.c0) - (a.grav * AGE + clock - a.c0) || a.c0 - b.c0;
  const docKey = (p) => (p.place.kind === "sauv" ? 0 : p.synQ ? 2 : p.grav === 3 ? 1 : p.grav === 2 ? 3 : 4);
  const inBed = (p) => p.pt && p.inBed && !p.away;
  const JOBS = {
    iao: (a, look) => {
      const w = folk.find((p) => p.sick && !p.retri && p.st === "wait" && !p.place); if (w) { if (look) return true; w.retri = a; return reassess(a, w); }
      const h = handQ.find((p) => !p.iaoOn); if (h) { if (look) return true; h.iaoOn = a; return handover(a, h); }
      const p = triQ[0]; if (p && !spots.triChair.by) { if (look) return true; triQ.shift(); spots.triChair.by = p; return triage(a, p); }
      return null;
    },
    doc: (a, look) => {
      const need = folk.filter((p) => p.pt && !p.docOn && ((inBed(p) && (!p.examined || (p.synQ && !p.synDone))) || (p.expected && p.place && !p.examined))).sort((x, y) => docKey(x) - docKey(y) || x.c0 - y.c0), p = need[0];
      if (!p) return null; if (look) return true; p.docOn = a; return consult(a, p);
    },
    ide: (a, look) => {
      const need = folk.filter((p) => p.pt && !p.ideOn && ((inBed(p) && p.place.kind !== "cc" && !p.ideDone) || (inBed(p) && p.careQ) || (p.expected && p.place && !p.ideDone))).sort((x, y) => (y.place.kind === "sauv") - (x.place.kind === "sauv") || (x.careQ ? 1 : 0) - (y.careQ ? 1 : 0) || y.grav - x.grav || x.c0 - y.c0), p = need.find((q) => !(q.careQ && CARE[q.info.motif][1] === "platre" && L.platre.who));
      if (!p) return null; if (look) return true; p.ideOn = a; return p.careQ ? treat(a, p) : settle(a, p);
    },
    as: (a, look) => {
      if (fetchQ.length) { if (look) return true; return fetch_(a, fetchQ.shift()); }
      const pl = L.places.find((q) => q.dirty && !q.cleaning); if (pl) { if (look) return true; pl.cleaning = a; return clean(a, pl); }
      return null;
    },
    br: (a, look) => {
      const key = (p) => p.grav * AGE + (t - p.req) * MIN;
      for (const p of folk.filter((q) => q.pt && q.need && !q.brOn && !q.docOn && !q.ideOn).sort((x, y) => key(y) - key(x))) {
        const im = L.imaging[p.need]; if (im && im.busy) continue;
        if (p.need === "hospU" && !L.slots.some((s) => !s.who && s.cart && s.cart.at === s.loc)) continue;
        if (p.need.startsWith("hosp") || p.need === "rea") { if (L.lift.busy) continue; }
        if (look) return true;
        p.brOn = a; if (im) { im.busy = p; p.imgOn = true; } if (p.need.startsWith("hosp") || p.need === "rea") L.lift.busy = p;
        a.job = p.need; a.t0 = clock; return p.need === "box" ? slotToBox(a, p) : im ? toImaging(a, p, im) : p.need === "uhcd" ? toUhcd(a, p) : toLift(a, p);
      }
      return null;
    },
  };

  /* ---------- L'arrivée à pied ---------- */
  const NAMES = [["Léo", "Lina"], ["Noé", "Inès"], ["Adam", "Jade"], ["Malo", "Zoé"], ["Sami", "Rose"], ["Hugo", "Nour"], ["Tom", "Lou"], ["Ilyès", "Mia"]], LAST = ["Petit", "Benali", "Moreau", "Diallo", "Garcia", "Nguyen", "Leroy", "Rossi"];
  const patient = (info, o = {}) => {
    info.nm = Math.floor(rnd() * 8); const sg = SIGNS[info.motif] || {}, look = lookOf(seq * 1.37 + rnd() * 99, { age: info.age, f: info.f });
    return person({ pt: true, info, grav: 0, sg, look, f: info.f, img: [], c0: clock, vit: vitals(info), meds: [], st: "in", v: (sg.walk === "limp" ? 9.5 : info.age > 75 ? 11 : info.age < 12 ? 17 : 15) * (.92 + .16 * rnd()), walk: sg.walk || "walk", carry: sg.hold || null, care: [...(sg.add || [])], ...o });
  };
  const goalFor = (p, loc, pose, sit) => { if (p.comp) p.comp.goal = { loc, pose, sit }; };
  function* companion(c, p) {
    let g = null;
    for (;;) {
      if (p.dead) { if (c.sitting) yield* standUp(c); c.doing = "rentre à la maison"; yield* go(c, L.exit); kill(c); return; }
      if (c.goal !== g && c.goal) {
        g = c.goal; if (g.wait) yield g.wait; yield* standUp(c); c.pose = "idle"; c.doing = `accompagne ${who(p)}`; yield* go(c, g.loc);
        if (g.sit) yield* sitAt(c, g.sit, S, 4.5, "sit"); c.pose = g.pose || "idle"; continue;
      }
      yield until(() => c.goal !== g || p.dead, 5 + 5 * rnd()); if (c.goal !== g) continue;
      if (c.sitting) { c.pose = pick(["sit", "sitPhone", "sitTalk", "sitWatch"]); c.add = c.pose === "sitPhone" ? ["phone"] : []; c.toward = p.x > c.x ? -1 : 1; c.doing = c.pose === "sitPhone" ? "donne des nouvelles à la famille" : `attend avec ${who(p)}`; }
      else { c.pose = pick(["idle", "cross", "talk", "listen", "look"]); lookAt(c, p); c.doing = c.pose === "talk" ? `rassure ${who(p)}` : `reste près de ${who(p)}`; }
    }
  }
  function* walkIn() {
    const p = patient(trace(rnd, false), { st: "q" }); put(p, L.street); p.fadeIn = t; ds.arr++; p.c0 = clock + plen(p.x, p.y, route(p.at, spots.desk[0])) / p.v * MIN * .8; p.arr0 = p.c0;
    p.held = p.carry; p.add = [...p.care]; p.doing = "arrive aux urgences";
    if (p.info.age < 15 || rnd() < (p.info.age > 75 ? .6 : .33)) {
      const kid = p.info.age < 15, f = rnd() < .5, c = person({ role: null, look: lookOf(seq * 2.1 + rnd() * 77, { age: kid ? 34 + 8 * rnd() : p.info.age > 60 && rnd() < .5 ? 48 : Math.max(20, p.info.age + 6 * rnd() - 3), f }), f, comp: null, isComp: p, v: p.v * 1.04, lane: p.lane - 5.5 }); put(c, L.street); c.fadeIn = t; p.comp = c; run(companion(c, p));
      if (kid && rnd() < .55) { p.care.push("teddy"); p.add.push("teddy"); if (!p.held) p.held = "one"; }
    }
    if (rnd() < .3 && !p.comp) { p.bag = true; if (!p.held) { p.add.push("bag"); p.held = "bag"; } }
    // La file du guichet, l'enregistrement.
    goalFor(p, at("h8", E, [11, 134]), "idle"); deskQ.push(p); let i = -1;
    while (!p.reg) { const k = deskQ.indexOf(p); if (k !== i) { i = k; p.doing = k ? "fait la queue à l'accueil" : "donne son nom à l'accueil"; const q = L.queue[Math.min(k, L.queue.length - 1)]; yield* go(p, at("h29", k ? O : N, q)); p.atDesk = k === 0; } else yield .25; if (p.atDesk) { p.pose = "talk"; } }
    p.pose = "idle"; deskQ.splice(deskQ.indexOf(p), 1); p.care.push("bracelet"); p.add = [...p.care];
    p.st = "triQ"; yield* takeSeat(p); triQ.push(p); yield* waitSeat(p, () => p.called, "attend d'être vu par l'infirmière d'accueil");
    yield* answer(p); goalFor(p, spots.triComp, "listen"); yield* go(p, spots.triChair); yield* sitAt(p, L.spots.triPos, S, 4.5, p.sg.walk === "limp" ? "sitLeg" : "sit"); p.st = "tri"; p.ready = true;
    yield () => p.trie; p.ready = false; p.called = null; yield* standUp(p); p.st = "wait"; spots.triChair.by = null;
    if (p.info.reo && p.grav === 1) { p.st = "out"; freeSeat(p); p.doing = "est orienté" + (p.f ? "e" : "") + " vers la maison médicale de garde"; ds.reo++; p.add = [...p.care, "paper"]; return yield* leave(p); }
    yield* backToSeat(p); yield* waitSeat(p, () => p.called || p.quit, "attend qu'un box se libère");
    if (p.quit) return yield* giveUp(p);
    yield* answer(p); p.st = "toBox"; freeSeat(p); yield* go(p, p.meet); p.ready = true;       // rejoint le soignant qui l'appelle ; la suite est dans fetch_
  }
  // Une place assise, une autre à côté pour celui qui accompagne ; sinon debout.
  const freeSeat = (p) => { if (p.seat) { p.seat.who = null; p.seat = null; } if (p.seat2) { p.seat2.who = null; p.seat2 = null; } };
  function* takeSeat(p) {
    const free = L.seats.filter((s) => !s.who); let s = null;
    if (p.comp) { const pr = free.filter((a) => free.some((b) => b.row === a.row && b.i === a.i + 1)); s = pr.length ? pick(pr) : null; if (s) p.seat2 = L.seats.find((b) => b.row === s.row && b.i === s.i + 1); if (p.seat2) p.seat2.who = p.comp; }
    s = s || (free.length ? pick(free) : L.stands.find((q) => !q.who) || pick(L.stands)); s.who = p; p.seat = s; yield* backToSeat(p);
  }
  function* backToSeat(p) {
    const s = p.seat; if (!s) return yield* takeSeat(p); p.doing = "va s'asseoir"; if (p.comp) goalFor(p, p.seat2 ? p.seat2.loc : at("h70", O, [66, 128], [s.pos[0] > 58 ? s.pos[0] + 5 : 60, s.pos[1] > 128 && s.pos[0] > 58 ? s.pos[1] : 136]), p.seat2 ? "sit" : "idle", p.seat2?.pos);
    yield* go(p, s.loc); if (!s.stand) yield* sitAt(p, s.pos, S, 4.5);
  }
  let away = 0;
  // Attendre : on s'occupe, on s'impatiente, on se lève un moment ; dès qu'on est appelé, on répond.
  function* waitSeat(p, cond, doing) {
    const ill = p.sg, kid = p.info.age < 12;
    while (!cond()) {
      const w = clock - p.arr0, r = rnd(), base = () => { p.add = [...p.care]; p.held = p.sitting && p.held === "bag" ? null : p.carry; p.doing = doing; };
      base(); if (ill.cough && rnd() < .6) p.coughs = 2;
      if (p.st === "wait" && w > p.info.patience && !p.fetch && !p.place && !p.sick) { p.quit = true; break; }
      if (away < 2 && r < (kid ? .5 : .2) + Math.min(.15, w / 600) && !ill.chair && ill.walk !== "limp" && !(p.st === "triQ" && triQ[0] === p)) {
        away++; yield* standUp(p); yield* errand(p, cond, w, kid); away--; if (!cond()) { p.doing = "retourne s'asseoir"; yield* go(p, p.seat.loc); if (!p.seat.stand) yield* sitAt(p, p.seat.pos, S); } continue;
      }
      if (p.sitting) {
        const night = (clock % 1440) / 60 < 6 || (clock % 1440) / 60 > 22, o = ill.hold && ill.hold !== "hand" ? ["sitSlump", "sit", "sitSlump"] : w > 90 ? ["sitTap", "sitWatch", "sitSleep", "sitPhone"] : ["sit", "sitPhone", "sitRead", "sitWatch"]; if (p.comp) o.push("sitTalk"); if (night || ill.sleepy) o.push("sitSleep", "sitSleep");
        p.pose = ill.walk === "limp" && rnd() < .6 ? "sitLeg" : pick(o); p.toward = 1; if (p.pose === "sitPhone") p.add = [...p.care.filter((x) => x !== "teddy" && x !== "rag"), "phone"]; if (p.pose === "sitRead") p.add = [...p.care.filter((x) => x !== "teddy" && x !== "rag"), "paper"]; if (/Phone|Read|Watch|Tap/.test(p.pose)) p.held = null;
        if (p.pose === "sitSleep") { p.held = null; p.doing = "s'est endormi" + (p.f ? "e" : "") + " en attendant"; }
      } else p.pose = pick(["idle", "cross", "phoneCall"]);
      yield until(cond, 6 + 7 * rnd());
    }
    p.add = [...p.care]; p.held = p.carry; p.pose = p.sitting ? "sit" : "idle";
  }
  function* errand(p, cond, w, kid) {
    const r = rnd(), stop = (s) => until(cond, s);
    if (kid && !spots.kids.by) { spots.kids.by = p; p.doing = "joue dans le coin des enfants"; yield* go(p, spots.kids); p.pose = "play"; yield stop(22 + 10 * rnd()); p.pose = "idle"; yield .3; spots.kids.by = null; return; }
    if (w > 45 && r < .4 && !spots.desk[1].by) { spots.desk[1].by = p; p.doing = "va demander si c'est encore long"; yield* go(p, spots.desk[1]); p.pose = "talk"; p.held = null; say(p, "C'est encore long ?", 3); askQ.push(p); yield until(() => p.told || cond(), 12); p.told = false; const i = askQ.indexOf(p); if (i >= 0) askQ.splice(i, 1); p.pose = "idle"; spots.desk[1].by = null; return; }
    if (r < .62 && !spots.vending.by) { spots.vending.by = p; p.doing = "s'achète une barre au distributeur"; yield* go(p, spots.vending); p.held = null; p.pose = "buy"; yield stop(3.4); p.pose = "idle"; spots.vending.by = null; if (!cond()) { p.add = [...p.care, "snack"]; p.pose = "drink"; yield stop(3); } return; }
    if (r < .8 && !spots.wc.by) { spots.wc.by = p; p.doing = "est aux toilettes"; yield* go(p, spots.wc); p.fading = t; yield 5 + 4 * rnd(); p.fading = null; p.fadeIn = t; p.doing = "se lave les mains"; yield* go(p, spots.sink); p.held = null; p.pose = "wash"; yield 3; p.pose = "idle"; spots.wc.by = null; return; }
    if (w > 30 && r < .9 && !spots.phoneOut.by) { spots.phoneOut.by = p; p.doing = "téléphone dehors"; yield* go(p, spots.phoneOut); p.add = [...p.care, "phone"]; p.pose = "phoneCall"; yield stop(10); p.pose = "idle"; spots.phoneOut.by = null; return; }
    if (!spots.fountain.by) { spots.fountain.by = p; p.doing = "prend un verre d'eau"; yield* go(p, spots.fountain); p.add = [...p.care, "cup"]; p.held = null; p.pose = "drink"; yield stop(6); p.pose = "idle"; spots.fountain.by = null; }
  }
  // On l'appelle : il lève la main, se lève, y va.
  function* answer(p) { p.doing = "répond à l'appel"; p.pose = p.sitting ? "sit" : "raise"; p.add = [...p.care]; yield .5; p.hop = .35; if (p.sitting) { yield* standUp(p); } p.held = null; p.pose = "raise"; say(p, "C'est moi !", 1.6); yield 1.3; p.pose = "idle"; p.held = p.carry; }
  // Parti sans avoir vu de médecin. Certains le font savoir, et la sécurité les raccompagne.
  function* giveUp(p) {
    p.st = "psa"; ds.psa++; log.push({ c0: p.c0, w: clock - p.c0, psa: true }); toast(`${who(p)[0].toUpperCase() + who(p).slice(1)} repart sans avoir vu de médecin, après ${fmt(clock - p.c0)} d'attente.`, "bad"); yield* standUp(p); freeSeat(p);
    goalFor(p, at("h8", E, [10, 126]), "idle"); p.held = null;
    if (rnd() < .5 && !spots.desk[1].by) { spots.desk[1].by = p; p.doing = "s'énerve à l'accueil"; yield* go(p, spots.desk[1]); p.pose = "angry"; say(p, pick(["Trois heures que j'attends !", "C'est une honte !", "Je m'en vais !"]), 3.5, "bad"); p.rowdy = true; yield until(() => p.escort, 14); if (p.escort) { yield 3.5; p.pose = "idle"; say(p, "Bon, bon…", 2); p.doing = "est raccompagné à la porte par la sécurité"; } p.rowdy = false; spots.desk[1].by = null; } else p.doing = "repart sans avoir vu de médecin";
    p.pose = "idle"; yield* leave(p);
  }
  function* leave(p) { p.st = p.st === "psa" ? "psa" : "out"; goalFor(p, L.exit, "idle"); yield* go(p, L.exit); p.fading = t; yield .8; kill(p); }

  /* ---------- Le tri ---------- */
  function* call(a, p, loc) { a.doing = "appelle " + who(p); yield* go(a, loc); a.pose = "call"; say(a, who(p).replace(/^l[ae] petite? /, "") + " ?", 2.6, "call"); calling = { text: who(p), until: t + 9 }; yield .9; p.called = a; yield 1.4; a.pose = "idle"; }
  function* triage(a, p) {
    const T0 = clock; yield* call(a, p, spots.iaoCall); a.doing = "trie " + who(p); yield* go(a, spots.iaoCare); yield () => p.ready; const m = due(a, P.TRI * Math.sqrt(p.info.fe)); prog(p, m); lookAt(a, p);
    yield* work(a, m * .35, [["talk", [], "demande à " + who(p) + " ce qui l'amène"], ["listen"]], p); p.pose = "sitArm"; p.add = [...p.care, "cuff"]; yield* work(a, m * .3, [["exam", [], "prend les constantes de " + who(p)], ["care"]]); measure(p); if (p.vit.pain >= 4) give(p, "pain", "Paracétamol 1 g"); if (p.vit.temp > 38.5) give(p, "temp", "Paracétamol 1 g"); p.add = [...p.care]; yield* go(a, spots.iaoDesk); a.debt = 0; yield* work(a, m * .35, [["type", [], "cote l'urgence de " + who(p)], ["talk"], ["type"]]); a.pose = "idle"; a.add = []; p.grav = p.info.grav; p.prog = null;
    for (const x of p.sg.iao || []) if (!p.care.includes(x) && x !== "oxygen") p.care.push(x); if (p.sg.iao?.includes("sling")) p.carry = "sling"; if (p.sg.iao?.length) p.care = p.care.filter((x) => x !== "teddy" || x === "teddy"); p.add = [...p.care]; p.trie = true; note("tri", clock - T0);
  }
  // Les constantes : relevées à la main au tri et aux rondes, en continu quand le patient est branché au scope.
  const measure = (p) => { const v = p.vit; p.meas = { c: clock, hr: Math.round(v.hr), sbp: Math.round(v.sbp), dbp: Math.round(v.dbp), rr: Math.round(v.rr), spo2: Math.round(v.spo2), temp: Math.round(v.temp * 10) / 10, gcs: Math.round(v.gcs), pain: Math.round(v.pain), news: p.info.age >= 16 ? news2(v) : null }; };
  const give = (p, k, name) => { p.vit.tx[k] = true; if (name && !p.meds.includes(name)) p.meds.push(name); };
  // Le premier traitement du motif, sans redire le paracétamol déjà donné.
  const firstCare = (p) => { let x = DETAIL[p.info.motif][3]; if (p.vit.tx.pain) x = x.replace(/^Paracétamol(, )?|(, )?antalgique$/, ""); if (x) { x = x[0].toUpperCase() + x.slice(1); if (!p.meds.includes(x)) p.meds.push(x); } };
  // L'état de quelqu'un se dégrade en salle d'attente : l'infirmière d'accueil le réévalue et le reclasse.
  function* reassess(a, p) {
    a.doing = "réévalue " + who(p) + ", dont l'état se dégrade"; const [x, y] = [p.x, p.y]; if (p.seat?.loc && p.sitting) yield* go(a, at(p.seat.loc.n, N, ...p.seat.loc.in.slice(0, -1), [p.seat.pos[0], p.seat.pos[1] + 7.4]), 1); else yield* go(a, p.slot ? p.slot.ide : spots.iaoCall, 1);
    lookAt(a, { x, y }); const m = due(a, 3); yield* work(a, m, [["exam"], ["care"]]); measure(p); if (p.info.grav < 4) { p.info.grav++; p.grav = p.info.grav; } if (p.st === "wait" && p.grav > 2 && !p.on) p.sg = { ...p.sg, chair: 1 }; p.sick = false; p.worsened = true; say(a, "Il faut le voir maintenant".replace("le", p.f ? "la" : "le"), 3, "bad"); toast(`${who(p)[0].toUpperCase() + who(p).slice(1)} s'aggrave en salle d'attente : l'infirmière d'accueil l'a reclassé${p.f ? "e" : ""}.`, "bad"); a.pose = "idle"; a.add = [];
  }
  /* ---------- Le guichet ---------- */
  function* admLife(a, i) {
    for (;;) {
      const p = i ? askQ[0] : deskQ[0];
      if (i && p) { askQ.shift(); a.doing = "répond à une question"; a.pose = "talk"; say(a, pick(["Encore un peu de patience", "On vous appelle bientôt", "Les urgences vitales d'abord"]), 3); yield 3; p.told = true; a.pose = "idle"; continue; }
      if (!i && p?.atDesk) { a.doing = "enregistre " + who(p); yield* work(a, 1.6 + rnd(), [["talk"], ["type"], ["type"]]); a.pose = "talk"; yield .5; p.reg = true; p.atDesk = false; a.pose = "idle"; yield .4; continue; }
      a.pose = pick(["type", "type", "phoneCall", "write"]); a.add = a.pose === "phoneCall" ? ["phone"] : a.pose === "write" ? ["clipboard"] : []; a.doing = { type: "saisit les dossiers d'admission", phoneCall: "répond au téléphone", write: "remplit un formulaire" }[a.pose];
      yield until(() => (i ? askQ.length : deskQ[0]?.atDesk), 7 + 5 * rnd()); a.add = []; a.pose = "idle";
    }
  }

  /* ---------- Les places ---------- */
  const usable = (pl) => !pl.who && !pl.dirty && (pl.kind === "cc" || pl.kind === "uhcd" || (pl.cartOf && pl.cartOf.at === pl.cart && !pl.cartOf.pusher && !pl.cartOf.rider));
  const freeOf = (kind) => L.places.filter((x) => x.kind === kind && usable(x));
  const uhcdOpen = () => !!sched.uhcd[hourOf(clock)];
  const choose = (p, boxWait) => { const ar = areaOf(p.info); if (ar === "sauv") return freeOf("sauv")[0] || freeOf("box")[0]; if (ar === "box") return freeOf("box")[0]; const fb = freeOf("box"); return freeOf("cc")[0] || (fb.length > 1 && !boxWait ? fb[0] : null); };
  const callPlaces = () => {
    const c = folk.filter((p) => p.pt && p.st === "wait" && !p.place && !p.quit && p.grav && (p.slot ? p.on === p.slot.cart : p.sitting || p.seat?.stand)); if (!c.length) return; c.sort(prio); const bw = c.some((p) => areaOf(p.info) === "box");
    for (const p of c) { const pl = choose(p, bw); if (!pl) continue; pl.who = p; p.place = pl; p.req = t; p.t1 = clock; p.fetch = true; if (p.slot) p.need = "box"; else if (p.grav === 4) fetchQ.unshift(p); else fetchQ.push(p); }
  };
  // Là où s'arrête un fauteuil roulant, au bord du lit ou de la table d'examen.
  const chairSpot = (pl) => (pl.kind === "cc" ? at(pl.pat.n, S, pl.pat.in[0], [pl.sit[0] - 9, pl.sit[1] - 12]) : at(pl.pat.n, N, pl.pat.in[0], [pl.bed[0] + 13, 36]));
  const settled = (p) => { p.st = "in"; p.inBed = true; p.called = null; p.carry = p.sg.hold === "belly" ? null : p.carry; p.held = null; if (p.place.kind === "cc") p.ideDone = true; note(p.place.kind === "cc" ? "ccwalk" : "walk", clock - (p.t1 || clock)); run(bedLife(p)); };
  // L'aide-soignant vient chercher le patient dans le hall ; un fauteuil roulant s'il ne peut pas marcher.
  function* fetch_(a, p) {
    const pl = p.place, G = p.sg.chair ? carts.find((c) => c.model === "wheelchair" && !c.rider && !c.pusher && !c.kept) : null;
    if (G) {
      G.kept = a; a.doing = "va chercher un fauteuil pour " + who(p); yield* grab(a, G); yield* drive(G, at("b84", O, [68, 124]), 0); a.pose = "call"; say(a, who(p) + " ?", 2.4, "call"); calling = { text: who(p), until: t + 9 }; p.meet = at("b84", E, [66, 131]); p.called = a; yield () => p.ready; p.ready = false;
      yield* glide(p, G.x, G.y, G.h, .6); ride(G, p); a.doing = "emmène " + who(p) + " en " + pl.name.toLowerCase(); goalFor(p, pl.comp || L.seats[0].loc, "idle"); a.pose = "idle";
      const dest = chairSpot(pl); yield* drive(G, dest);
      G.rider = null; p.on = null; p.at = dest; p.pose = "idle"; yield* go(p, pl.pat); letGo(a); G.kept = null;
    } else {
      p.meet = at("b84", E, [70, 126]); yield* call(a, p, spots.call2); yield until(() => p.ready, 25); p.ready = false; a.doing = "accompagne " + who(p) + " en " + pl.name.toLowerCase();
      goalFor(p, pl.comp || L.seats[0].loc, "idle"); const k = run(go(a, pl.foot || pl.ide)); a.v = Math.min(V.as, p.v * 1.05); yield 1; yield* go(p, pl.pat); yield () => k.done; a.v = V.as;
    }
    if (p.comp && pl.comp) goalFor(p, pl.comp, pl.kind === "cc" ? "idle" : "sit", pl.kind === "cc" ? null : [end(pl.comp)[0], end(pl.comp)[1] + .3]);
    lookAt(a, p); a.pose = "talk"; yield .8; a.pose = "idle";
    if (pl.kind === "cc") yield* sitAt(p, pl.sit, S, 5.6, p.sg.walk === "limp" ? "sitLeg" : "sit"); else { if (p.grav > 1 && !p.sg.out && p.info.motif !== 9) p.gown = true; yield* climb(p, pl.cartOf); a.pose = "care"; yield 1; p.cover = true; a.pose = "idle"; }
    settled(p);
  }
  // Dans le lit : il attend, il a mal, il dort, il téléphone. Les soignants prennent la main quand ils sont là.
  function* bedLife(p) {
    while (p.inBed || p.away) {
      if (!p.docOn?.near && !p.ideOn?.near && !p.away) {
        const lie = p.lying, sick = p.sg.hurt && !p.examined, out = p.sg.out_ && !p.stable; p.add = [...p.care.filter((x) => x !== "teddy")]; if (p.info.motif === 7 && !p.add.includes("oxygen")) { p.care.push("oxygen"); p.add.push("oxygen"); }
        p.pose = out ? "lieOut" : lie ? (sick ? "lieHurt" : pick(p.sg.sleepy ? ["lieSleep", "lieSleep", "lie"] : ["lie", "liePhone", "lieSleep", "lie"])) : p.sg.walk === "limp" ? pick(["sitLeg", "sitPhone", "sit"]) : pick(["sit", "sitPhone", "sitWatch"]);
        p.doing = p.going ? "attend son ordonnance et son courrier" : p.careOn ? "reçoit ses soins" : p.careQ ? "attend " + (CARE[p.info.motif][1] === "platre" ? "son plâtre" : "ses soins") : p.waitAval ? "attend qu'un lit se libère dans les étages" : p.need ? "attend le brancardier" : !p.examined ? "attend le médecin" : p.img.length ? "attend son tour en imagerie" : p.bedAt > clock ? "attend : on cherche un lit dans les étages" : p.avisAt > clock ? "attend l'avis du spécialiste" : p.readAt > clock && !(p.info.bio && !(p.labAt <= clock)) ? "attend le compte rendu du radiologue" : p.info.bio && !(p.labAt <= clock) ? "attend les résultats du laboratoire" : "attend que le médecin revienne conclure";
        if (/hone/.test(p.pose)) p.add.push("phone"); if (p.sg.cough && rnd() < .5) p.coughs = 2; if (p.pose === "lieSleep" && rnd() < .5) say(p, "zzz", 4, "z");
      }
      yield until(() => !p.inBed && !p.away, 5 + 7 * rnd());
    }
  }

  /* ---------- Les soins ---------- */
  const seen = (p) => { const w = clock - p.c0; p.seen = true; waits.push({ c: clock, w }); if (waits.length > 60) waits.shift(); log.push({ c0: p.c0, w }); if (log.length > 900) log.shift(); ds.seen++; ds.w += w; };
  function* consult(a, p) {
    const syn = p.examined, pl = p.place, T0 = clock, full = syn ? P.SYN : P.EXAM[p.info.grav] * p.info.fe, grave = p.info.grav === 4, D = DETAIL[p.info.motif]; a.doing = p.expected ? "se prépare au déchocage" : syn ? "apporte les résultats à " + who(p) : "va examiner " + who(p);
    a.jobEnd = p.docEnd = clock + full + 1; yield* go(a, pl.doc, grave); if (p.expected) { a.pose = "cross"; yield () => p.inBed; a.debt = 0; }
    const m = due(a, full); a.jobEnd = p.docEnd = clock + m; if (!syn) seen(p); note("docwalk", clock - T0); a.near = true; lookAt(a, p); prog(p, m); const lying = p.lying;
    if (syn) { p.pose = lying ? "lie" : "sit"; yield* work(a, m * .3, [["read", ["tablet"], "relit les résultats de " + who(p)]]); yield* work(a, m * .4, [["talk", ["tablet"], "explique les résultats à " + who(p)], ["listen"]], p); say(p, p.info.hosp ? "Je dois rester ?" : "Ouf, merci !", 2.4); yield* work(a, m * .3, [["write", ["clipboard"], p.info.hosp ? "rédige la demande d'hospitalisation" : "rédige l'ordonnance"]]); }
    else if (p.sg.out_ && grave && !p.stable) { p.pose = "lieOut"; p.cpr = true; yield* work(a, m * .35, [["cpr", [], "masse, il faut faire repartir le cœur"]]); p.cpr = false; p.stable = true; give(p, "stable", "Adrénaline 1 mg"); p.pose = "lie"; say(a, "On a un pouls !", 3, "good"); yield* work(a, m * .4, [["exam", [], "stabilise " + who(p)], ["inject", ["syringe"]], ["exam", ["penlight"]]]); yield* work(a, m * .25, [["write", ["clipboard"], "note la réanimation"]]); }
    else { p.pose = lying ? "lie" : "sit"; yield* work(a, m * .25, [["talk", [], "interroge " + who(p)], ["listen"]], p); yield* work(a, m * .4, [["exam", [], "examine " + who(p)], ["inject", ["penlight"]], ["exam"], ["care"]], p); if (D[3] && p.info.grav > 1) firstCare(p); yield* work(a, m * .35, [["write", ["clipboard"], tests(p.info) ? "prescrit " + [p.info.bio && "un bilan", p.info.radio && "une radio", p.info.scan && "un scanner ou une échographie"].filter(Boolean).join(", ") : "note l'examen de " + who(p)], ["phoneCall", ["phone"], "téléphone pour " + who(p)], ["write", ["clipboard"]]]); }
    a.near = false; p.prog = null; p.docOn = null; a.add = []; a.pose = "idle";
    if (syn) { p.synDone = true; p.synQ = false; } else { p.examined = true; p.img = []; if (p.info.radio) p.img.push("radio"); if (p.info.scan) p.img.push("scan"); nextImage(p); }
    check(p);
  }
  function* settle(a, p) {
    const pl = p.place, T0 = clock, full = (P.INST + (p.info.ecg ? P.ECG : 0)); a.doing = p.expected ? "prépare le déchocage" : "va installer " + who(p); a.jobEnd = p.ideEnd = clock + full + 1;
    yield* go(a, pl.ide, p.info.grav === 4); if (p.expected) { a.pose = "drip"; yield () => p.inBed; a.debt = 0; } const m = due(a, full), u = m / full; a.jobEnd = p.ideEnd = clock + m; note("idewalk", clock - T0); a.near = true; lookAt(a, p); a.prog = { c: clock, m }; p.monitor = true;
    p.pose = p.sg.out_ && !p.stable ? "lieOut" : "lieArm"; p.add = [...p.care, "cuff"]; yield* work(a, P.INST * .35 * u, [["care", [], "prend les constantes de " + who(p)], ["exam"]]); measure(p); p.add = [...p.care]; const v = p.vit;
    if (v.spo2 < 94) { give(p, "o2", "Oxygène"); if (!p.care.includes("oxygen")) p.care.push("oxygen"); } if (v.pain >= 4 || v.tx.pain) give(p, "pain", v.pain >= 7 ? "Morphine, titrée" : "Paracétamol 1 g"); if (v.temp > 38.5) give(p, "temp", "Paracétamol 1 g"); p.add = [...p.care];
    yield* work(a, P.INST * .35 * u, p.info.bio ? [["inject", ["syringe"], "fait une prise de sang à " + who(p)], ["care", ["tubes"]]] : [["talk", [], "rassure " + who(p)], ["care"]], p);
    if (p.info.grav > 1) { p.drip = true; if (v.sbp < 105 || p.info.grav > 2) give(p, "fluid", v.sbp < 105 ? "Remplissage, 500 ml" : null); } yield* work(a, P.INST * .3 * u, [["drip", [], p.drip ? "pose une perfusion à " + who(p) : "installe " + who(p)], ["write", ["clipboard"]]]);
    if (p.info.ecg) { p.gown = true; p.care.push("electrodes"); p.add = [...p.care]; yield* work(a, P.ECG * u, [["care", [], "fait l'ECG de " + who(p)], ["look"]]); p.care = p.care.filter((x) => x !== "electrodes"); }
    a.near = false; a.prog = null; a.add = []; p.ideOn = null; p.ideDone = true; p.add = [...p.care]; if (p.info.bio) p.labAt = clock + P.LAB * p.info.fr; check(p);
    if (p.info.bio) { a.doing = "envoie les tubes au laboratoire"; a.pose = "idle"; a.add = ["tubes"]; a.held = "one"; yield* go(a, spots.board); a.pose = "care"; yield .8; }
  }
  // Le soin qui répare : l'attelle, les points, le plâtre. On en repart différent.
  function* treat(a, p) {
    const [m0, where, what] = CARE[p.info.motif], after = p.sg.after || [], T0 = clock; a.doing = what.toLowerCase() + " : " + who(p); p.careQ = false; p.careOn = true; a.jobEnd = p.ideEnd = clock + m0 + 3;
    const done = () => { p.care = p.care.filter((x) => !["rag", "ice", "splint", "bandHead", "sling", "mask", "oxygen", "scarf"].includes(x) || (x === "mask" && p.info.motif === 5)).concat(after); p.walk = p.sg.out || "walk"; p.carry = p.sg.outHold || null; if (p.walk === "crutch") p.v = 11; else p.v = Math.max(p.v, 12); };
    if (where === "platre") {
      const R = L.platre; R.who = p; const pl = p.place; let G = null; yield* go(a, pl.foot || pl.ide); lookAt(a, p); a.pose = "talk"; say(a, "On va vous plâtrer", 2.2); yield 1; a.pose = "idle"; p.inBed = false; p.away = false; goalFor(p, R.chair, "idle");
      if (p.sg.chair) G = carts.find((c) => c.model === "wheelchair" && !c.rider && !c.pusher && !c.kept);
      if (G) { G.kept = a; yield* grab(a, G); yield* drive(G, chairSpot(pl)); }
      if (p.lying) yield* getDown(p, pl.pat); else yield* standUp(p); p.gown = false; p.cover = false; p.drip = false; p.monitor = false; p.held = p.carry;
      if (G) { yield* go(p, chairSpot(pl)); yield* glide(p, G.x, G.y, G.h, .5); ride(G, p); release(pl); yield* drive(G, at("b180", S, [180, 105], [186, 103])); G.rider = null; p.on = null; p.at = at("b180", S, [180, 105], [186, 103]); p.pose = "idle"; yield* go(p, R.pat); letGo(a); G.kept = null; } else { const k = run(go(a, R.carer)); yield* go(p, R.pat); release(pl); yield () => k.done; }
      p.held = null; const arm = after.includes("castArm"); yield* sitAt(p, R.sit, S, 5.6, arm ? "sitArm" : "sitLeg"); yield* go(a, R.carer); lookAt(a, p); a.pose = arm ? "care" : "wrap"; const m = due(a, m0); prog(p, m); note("care", clock - T0);
      yield min(m * .3); p.care = p.care.filter((x) => x !== "splint" && x !== "sling" && x !== "ice"); p.care.push(arm ? "castArm" : "castLeg"); p.add = [...p.care]; yield min(m * .6); a.pose = "talk"; say(a, arm ? "Six semaines sans sport" : "Et voilà des béquilles !", 2.6); yield min(m * .1); p.prog = null; done(); p.care = [...new Set(p.care)]; p.add = [...p.care]; p.ideOn = null; p.careOn = false; p.careDone = true; p.done = true; R.who = null;
      p.pose = "sit"; run(goHome(p, false)); a.pose = "care"; a.doing = "nettoie la salle des plâtres"; yield 2; return;
    }
    yield* go(a, p.place.kind === "cc" ? p.place.ide : p.place.ide); a.near = true; lookAt(a, p); const m = due(a, m0); prog(p, m); (p.vit.tx.pain && /ntalgique|aracétamol/.test(what)) || p.meds.includes(what) || p.meds.push(what); p.pose = p.lying ? "lieArm" : p.sg.walk === "limp" ? "sitLeg" : "sitArm"; note("care", clock - T0);
    a.pose = /oints|Injec|Antal/.test(what) ? "inject" : "care"; a.add = /oints|Injec/.test(what) ? ["syringe"] : []; yield min(m * .4); a.add = []; a.pose = after.some((x) => /band|splint/.test(x)) ? "care" : "talk"; yield min(m * .3); done(); p.care = [...new Set(p.care)]; p.add = [...p.care.filter((x) => x !== "crutches")]; yield min(m * .3);
    a.near = false; p.prog = null; p.ideOn = null; p.careOn = false; p.careDone = true; a.pose = "idle"; dispose(p);
  }
  // Tout est là ? Le médecin revient conclure, sinon on passe au soin.
  const check = (p) => { if (p.done || !p.examined || p.img.length || p.imgOn || !p.ideDone || p.docOn) return; if (p.info.bio && !(p.labAt <= clock)) return; if (p.readAt > clock) return; if (!p.synDone && tests(p.info)) { p.synQ = true; return; } if (p.info.avis && !(p.avisAt <= clock)) { if (p.avisAt == null) p.avisAt = clock + P.AVIS * p.info.fr; return; } dispose(p); };
  const dispose = (p) => {
    if (p.info.hosp && p.place.kind !== "cc" && !(p.bedAt <= clock)) { if (p.bedAt == null) { p.synQ = false; p.bedAt = clock + P.FIND * p.info.fr; } return; }
    p.done = true; p.synQ = false;
    if (!p.careDone && !p.info.hosp) { p.careQ = true; p.req = t; return; }
    if (!p.info.hosp) { if (!p.going) { p.going = true; run(goHome(p, true)); } return; }
    if (p.place.kind === "cc") { p.info.hosp = false; return dispose(p); }
    if (p.place.kind === "sauv" || p.grav === 4) { p.need = "rea"; p.req = t; return; }
    if (aval > 0) { aval--; p.need = "hosp"; p.req = t; return; }
    const u = uhcdOpen() ? freeOf("uhcd")[0] : null; if (u) { u.who = p; p.uhcdTo = u; p.need = "uhcd"; p.req = t; return; }
    p.waitAval = true; p.where = "box"; p.avalT = clock; avalQ.push(p);
  };
  const release = (pl) => { pl.who = null; pl.dirty = true; };
  function* goHome(p, fromBed) {
    const pl = p.place; p.doing = "attend son ordonnance et son courrier"; yield min(P.OUT * .7); p.st = "getup"; p.inBed = false; p.away = false; ds.home++; yield .3;
    if (fromBed) { if (p.lying) { yield* getDown(p, pl.pat); } else yield* standUp(p); p.gown = false; p.cover = false; p.drip = false; p.monitor = false; release(pl); } else yield* standUp(p);
    p.place = null; p.add = [...p.care]; p.held = p.carry; p.pose = "idle"; p.doing = "rentre à la maison, soigné" + (p.f ? "e" : ""); say(p, pick(["Merci !", "Au revoir !", "Merci à tous !"]), 2.2, "good"); if (p.walk !== "crutch") { p.pose = "wave"; yield 1.4; p.pose = "idle"; }
    if (rnd() < .55 && !spots.desk[1].by) { spots.desk[1].by = p; goalFor(p, at("h29", N, [44, 121]), "idle"); p.st = "out"; p.doing = "récupère son ordonnance à l'accueil"; yield* go(p, spots.desk[1]); p.pose = p.walk === "crutch" ? "crutchIdle" : "talk"; askQ.push(p); yield until(() => p.told, 9); const i = askQ.indexOf(p); if (i >= 0) askQ.splice(i, 1); p.pose = "idle"; if (p.walk !== "crutch" && !p.held) { p.add.push("paper"); p.held = "one"; } spots.desk[1].by = null; }
    if (p.info.age < 12) { p.pose = "jump"; yield 1.2; p.pose = "idle"; } p.doing = "rentre à la maison"; yield* leave(p);
  }
  function* clean(a, pl) {
    a.doing = "désinfecte " + pl.name.toLowerCase(); a.add = ["spray", "rag"]; a.held = "tray"; yield* go(a, pl.kind === "cc" ? pl.pat : pl.pat); a.held = null; if (pl.bed) lookAt(a, { x: pl.bed[0], y: pl.bed[1] }); else a.face = N; a.pose = "wipe"; yield 2.4; if (pl.kind !== "cc") { yield* go(a, pl.doc); a.face = O; a.pose = "wipe"; yield 1.6; } pl.dirty = false; pl.cleaning = null;
  }

  /* ---------- Les brancardiers ---------- */
  const nextImage = (p) => { p.need = null; const k = p.img[0]; if (!k) return; p.req = t; const walks = k === "radio" && (p.place.kind === "cc" || (p.info.grav <= 2 && !p.sg.chair && p.info.age < 75 && p.info.motif !== 19)); if (walks) run(walkImage(p)); else if (p.place.kind === "cc") { p.img.shift(); nextImage(p); check(p); } else p.need = k; };
  const imageDone = (p) => { p.imgOn = false; p.away = false; const k = p.img.shift(); p.readAt = Math.max(p.readAt || 0, clock + P.READ[k] * p.info.fr); (p.shots ||= {})[k] = p.readAt; nextImage(p); check(p); };
  function* shoot(p, im, k) { prog(p, k === "scan" ? P.SCAN : P.RADIO); im.on = p; p.doing = "passe " + im.name; p.pose = "lie"; p.add = p.care.filter((x) => x !== "teddy"); if (k === "scan") { yield* glide(p, im.in[0], im.in[1], im.h, 2); yield min(P.SCAN - 4 * MIN); yield* glide(p, ...im.table, im.h, 2); } else yield min(P.RADIO); im.on = null; p.prog = null; }
  // La radio à pied : il se lève, y va, s'allonge, revient.
  function* walkImage(p) {
    const im = L.imaging.radio; p.imgOn = true; yield () => !im.busy && !p.docOn && !p.ideOn && p.inBed; const T0 = clock, pl = p.place; im.busy = p; p.away = true; p.inBed = false; p.imgEnd = clock + P.RADIO_WALK + P.RADIO; p.doing = "va à la radio";
    if (p.lying) yield* getDown(p, pl.pat); else yield* standUp(p); p.held = p.carry; p.pose = "idle"; yield* go(p, im.foot); yield* climb(p, null, ...im.table, im.h, im.z); yield* shoot(p, im, "radio"); yield* getDown(p, im.foot); im.busy = null; p.held = p.carry; p.doing = "revient de la radio"; yield* go(p, pl.pat); p.held = null;
    if (pl.kind === "cc") yield* sitAt(p, pl.sit, S, 5.6, p.sg.walk === "limp" ? "sitLeg" : "sit"); else yield* climb(p, pl.cartOf); note("radioW", clock - T0); p.inBed = true; imageDone(p);
  }
  function* toImaging(a, p, im) {
    const k = p.need, G = p.place.cartOf, T0 = clock; a.jobEnd = p.imgEnd = clock + P[k === "scan" ? "SCAN_TRIP" : "RADIO_TRIP"] + P[k === "scan" ? "SCAN" : "RADIO"]; a.doing = "vient chercher " + who(p) + " pour " + im.name; yield* grab(a, G); p.need = null; p.away = true; p.inBed = false; p.pose = "lie"; p.doing = k === "scan" ? "part au scanner" : "part à la radio"; a.doing = "emmène " + who(p) + (k === "scan" ? " au scanner" : " à la radio");
    yield* drive(G, im.side); im.help = true; a.pose = "lift"; yield .8; yield* shiftTo(p, ...im.table, im.h, im.z); letGo(a); a.pose = "idle"; a.doing = "attend la fin de l'examen dans le couloir"; const w = run((function* () { yield* go(a, im.wait); a.pose = "read"; a.add = ["phone"]; })());
    im.help = false; yield* shoot(p, im, k); yield () => w.done; a.add = []; a.pose = "idle"; a.doing = "ramène " + who(p); im.help = true; yield* grab(a, G); yield* toCart(p, G); im.help = false; im.busy = null; yield* drive(G, p.place.cart); letGo(a); a.pose = "idle"; p.brOn = null; p.inBed = true; note(k, clock - T0); imageDone(p);
  }
  function* wipeCart(a, G) { a.doing = "désinfecte son brancard"; a.pose = "wipe"; a.add = ["spray", "rag"]; yield 2.2; a.add = []; a.pose = "idle"; G.dirty = false; }
  function* toLift(a, p) {
    const T0 = clock, U = p.need === "hospU"; let G = p.place.cartOf, back = p.place.cart, slot = null; a.jobEnd = clock + P.HOSP_TRIP + P.AWAY; a.doing = "vient chercher " + who(p) + " pour monter à l'étage";
    if (U) { slot = L.slots.find((s) => !s.who && s.cart && s.cart.at === s.loc); slot.who = p; G = slot.cart; back = slot.loc; yield* grab(a, G); yield* drive(G, p.place.side); a.pose = "lift"; yield .6; yield* toCart(p, G); a.pose = "idle"; } else yield* grab(a, G);
    const pl = p.place; p.need = null; p.inBed = false; p.away = false; p.st = "ride"; p.doing = "monte dans les étages"; p.pose = "lie"; a.doing = "monte " + who(p) + " à l'étage"; goalFor(p, at("b254", N, [262, 120]), "idle"); if (U) release(pl);
    yield* drive(G, L.lift.loc); yield 1; L.lift.shut = true; yield 1; ds.hosp++; if (p.comp) { p.comp.fading = t; const c = p.comp; setTimeoutSim(1, () => kill(c)); p.comp = null; } G.fading = a.fading = p.fading = t; yield .8; kill(p); G.rider = null; G.hidden = a.hidden = true;
    yield min(P.AWAY); G.hidden = a.hidden = false; G.fading = a.fading = null; G.fadeIn = a.fadeIn = t; L.lift.shut = false; yield .8; a.doing = "redescend avec le brancard vide"; yield* drive(G, back); L.lift.busy = null; letGo(a); yield* wipeCart(a, G); if (U) slot.who = null; else { pl.who = null; } note("hosp", clock - T0);
  }
  const setTimeoutSim = (s, f) => run((function* () { yield s; f(); })());
  function* toUhcd(a, p) {
    const T0 = clock, pl = p.place, u = p.uhcdTo, G = pl.cartOf; p.uhcdTo = null; a.jobEnd = clock + P.UHCD_TRIP; a.doing = "transfère " + who(p) + " à l'UHCD"; yield* grab(a, G); p.need = null; p.inBed = false; p.away = true; p.pose = "lie"; yield* drive(G, u.side); a.pose = "lift"; yield .6; yield* shiftTo(p, u.bed[0], u.bed[1] + .6, S, u.z); a.pose = "idle";
    p.place = u; p.away = false; p.inBed = true; p.brOn = null; p.where = "uhcd"; p.waitAval = true; p.avalT = p.avalT || clock; ds.uhcd++; avalQ.push(p); avalQ.sort((x, y) => x.avalT - y.avalT); serveAval(); a.doing = "ramène le brancard vide"; yield* drive(G, pl.cart); letGo(a); yield* wipeCart(a, G); pl.who = null; note("uhcd", clock - T0);
  }
  function* slotToBox(a, p) {
    const s = p.slot, G = s.cart, pl = p.place; a.doing = "emmène " + who(p) + " en " + pl.name.toLowerCase(); a.jobEnd = clock + 14; yield* grab(a, G); p.need = null; p.st = "toBox"; p.pose = "lie"; goalFor(p, pl.comp || L.seats[0].loc, "idle"); yield* drive(G, pl.side); a.pose = "lift"; yield .7; say(a, "Un, deux, trois !", 1.6); yield* toCart(p, pl.cartOf); a.pose = "idle"; p.brOn = null; p.slot = null; settled(p);
    a.doing = "ramène le brancard à sa place"; yield* drive(G, s.loc); letGo(a); yield* wipeCart(a, G); s.who = null;
  }
  const serveAval = () => {
    while (aval > 0 && avalQ.length) { const p = avalQ.shift(); aval--; p.waitAval = false; p.need = p.where === "uhcd" ? "hospU" : "hosp"; p.req = t; }
    if (uhcdOpen()) for (let u = freeOf("uhcd")[0]; u && avalQ.some((p) => p.where === "box"); u = freeOf("uhcd")[0]) { const p = avalQ.find((q) => q.where === "box"); avalQ.splice(avalQ.indexOf(p), 1); p.waitAval = false; u.who = p; p.uhcdTo = u; p.need = "uhcd"; p.req = t; }
  };

  /* ---------- Les secours ----------
     Ambulance privée (deux personnes), pompiers (trois), SMUR (trois, avec un médecin). L'équipage sort le brancard,
     fait ses transmissions à l'infirmière d'accueil, passe le patient sur un brancard de l'hôpital, nettoie le sien et repart. */
  const veh = (o) => { const V_ = { kind: "veh", id: ++seq, x: 0, y: 0, h: N, vel: 0, top: 95, path: [], wd: 0, doors: 0, open: 0, siren: false, alpha: 1, ...o }; vehs.push(V_); return V_; };
  const stepVeh = (v, dt) => {
    let d = 0, x = v.x, y = v.y; for (const [px, py] of v.path) { d += Math.hypot(px - x, py - y); x = px; y = py; }
    let lim = v.path.length ? (v.through ? v.top : Math.min(v.top, 5 + 1.5 * d)) : 0; for (const o of vehs) if (o !== v && v.path.length) { const f = (o.x - v.x) * Math.cos(v.h) + (o.y - v.y) * Math.sin(v.h), s = Math.abs((o.x - v.x) * Math.sin(v.h) - (o.y - v.y) * Math.cos(v.h)); if (f > 20 && f < 95 && s < 16) lim = Math.min(lim, Math.max(0, (f - 66) * 1.6)); }
    v.vel += Math.max(-150 * dt, Math.min(45 * dt, lim - v.vel)); v.pitch = (lim - v.vel) * .0004;
    if (v.path.length) { let rem = 30, lx = v.x, ly = v.y, cx = v.x, cy = v.y; for (const [px, py] of v.path) { const g = Math.hypot(px - cx, py - cy); if (g >= rem) { lx = cx + (px - cx) / g * rem; ly = cy + (py - cy) / g * rem; break; } rem -= g; lx = cx = px; ly = cy = py; } if (Math.hypot(lx - v.x, ly - v.y) > 2) { const dh = wrap(Math.atan2(ly - v.y, lx - v.x) - v.h); v.h += Math.sign(dh) * Math.min(Math.abs(dh), Math.max(.2, v.vel / 34) * dt); } }
    let s = v.vel * dt; v.wd += s; while (s > 0 && v.path.length) { const [tx, ty] = v.path[0], dd = Math.hypot(tx - v.x, ty - v.y); if (dd <= s) { v.x = tx; v.y = ty; v.path.shift(); s -= dd; } else { v.x += (tx - v.x) / dd * s; v.y += (ty - v.y) / dd * s; s = 0; } }
    v.open += Math.sign(v.doors - v.open) * Math.min(Math.abs(v.doors - v.open), 1.6 * dt);
  };
  const HANDS = [at("aW", E, [15, 61]), at("a28", E, [37, 61])];
  function* rescue(q) {
    const info = q.info, grave = info.grav === 4, kind = grave ? "smur" : info.motif === AVPI || rnd() < .55 ? "vsav" : "ambulance", role = { smur: "smur", vsav: "sp", ambulance: "amb" }[kind], A = L.amb;
    const v = veh({ model: kind, siren: grave || kind === "vsav" }); [v.x, v.y] = A.start; let bay = A.bays.find((b) => !b.by), hold = null;
    if (!bay) { hold = A.hold.find((h) => !h.by); if (hold) { hold.by = v; v.path = [[hold.x, hold.y]]; } yield () => (bay = A.bays.find((b) => !b.by)); if (hold) hold.by = null; } bay.by = v; v.bay = bay;
    const p = patient(info, { st: "amb", c0: q.t }); p.hidden = true; p.pose = p.sg.out_ ? "lieOut" : p.sg.hurt ? "lieHurt" : "lie"; p.lying = true; p.held = null; p.arr0 = q.t; p.cover = true; if (info.motif === 7) p.care.push("oxygen"); p.add = [...p.care]; ds.arr++; if (grave) { p.expected = true; const pl = freeOf("sauv")[0] || freeOf("box")[0]; if (pl) { pl.who = p; p.place = pl; p.t1 = clock; } }
    v.path = bay.app.map((z) => [...z]); yield () => !v.path.length && v.vel < 1; v.siren = false; v.doors = 1; yield .8;
    // L'équipage descend, tire le brancard par l'arrière.
    const G = cart("stretcherPro", { n: "outN", h: N, in: [[bay.x, 61], bay.inside] }, null); G.x = bay.x; G.y = bay.inside; G.y = bay.inside[1]; G.h = N; G.hidden = true; const n = kind === "ambulance" ? 2 : 3, crew = [];
    for (let i = 0; i < n; i++) { const c = staff(role, { n: "outN", h: N, in: [[bay.x, 61], [bay.x + [0, 9, -9][i], [51, 54, 54][i]]] }, { crew: v, fadeIn: t }); c.doing = kind === "vsav" ? "pompier, amène " + who(p) : kind === "smur" ? ["ambulancier", "infirmier", "médecin"][i] + " du SMUR, amène " + who(p) : "ambulancier, amène " + who(p); if (kind === "smur" && i === 1) c.add = ["kit"], (c.held = "bag"); crew.push(c); }
    const [c0, c1, c2] = crew; yield .6; G.hidden = p.hidden = false; G.fadeIn = t; ride(G, p); p.pose = p.sg.out_ ? "lieOut" : p.sg.hurt ? "lieHurt" : "lie"; c0.pushing = G; G.pusher = c0; crew.slice(1).forEach((c, i) => (c.follow = { G, f: 3.5 - 2 * i, s: i ? -7 : 7 }));
    G.segs = [{ x: bay.x, y: 60, rev: true }]; G.v = 12; yield () => !G.segs.length; G.at = { n: "outN", h: N, in: [[bay.x, 61], [bay.x, 60.01]] };
    let over = null;
    if (grave) { if (!p.place) { yield* drive(G, HANDS[0], 1); yield () => { const pl = freeOf("sauv")[0] || freeOf("box")[0]; if (pl) { pl.who = p; p.place = pl; p.t1 = clock; } return pl; }; } p.grav = info.grav; yield* drive(G, p.place.side, 1); over = p.place.cartOf; }
    else {
      let hs; yield () => (hs = HANDS.find((h) => !h.by)); hs.by = v; yield* drive(G, hs); p.st = "hand"; p.doing = "attend avec son équipage"; handQ.push(p); measure(p); if (p.info.motif === 7 || p.vit.spo2 < 92) give(p, "o2", "Oxygène"); c1.pose = "write"; c1.add = ["clipboard"]; if (c2) c2.pose = "talk"; let on = true;
      crew.forEach((c, i) => run((function* () { yield 4 + 3 * i; while (on) { if (!p.iaoOn) { const k = pick(i ? ["cross", "phone", "talk", "idle", "write"] : ["idle", "talk", "look"]); c.pose = k === "phone" ? "read" : k; c.add = k === "phone" ? ["phone"] : k === "write" ? ["clipboard"] : []; c.doing = p.trie ? "attend qu'une place se libère, son brancard est bloqué" : "attend l'infirmière d'accueil pour les transmissions"; if (rnd() < .3) p.pose = pick(p.sg.hurt ? ["lieHurt", "lie"] : ["lie", "lieSleep", "liePhone"]); } yield until(() => !on, 6 + 5 * rnd()); } c.add = []; c.pose = "idle"; })()));
      yield () => p.trie;
      // Un box tout de suite s'il y en a un ; sinon l'attente couchée, dès qu'un brancard de l'hôpital est libre.
      let sl = null; yield () => { const c = folk.filter((q_) => q_.pt && q_.st === "wait" && !q_.place && prio(q_, p) < 0).length; const pl = c ? null : choose(p, true); if (pl && pl.kind !== "cc") { pl.who = p; p.place = pl; p.t1 = clock; return true; } sl = L.slots.find((s) => !s.who && s.cart && s.cart.at === s.loc && !s.cart.pusher); if (sl) sl.who = p; return !!sl; }; on = false; yield .1;
      if (p.place) { yield* drive(G, p.place.side); over = p.place.cartOf; } else { yield* drive(G, at(sl.loc.n, E, [sl.bed[0] + 1, 65])); over = sl.cart; p.slot = sl; } hs.by = null;
    }
    crew.slice(1).forEach((c) => (c.pose = "lift")); c0.pose = "lift"; say(c0, "Un, deux, trois !", 1.6); yield .9; yield* toCart(p, over); crew.forEach((c) => (c.pose = "idle")); p.expected = false;
    if (p.slot) { p.st = "wait"; run(slotLife(p)); } else settled(p);
    yield .6; c1.pose = "salute"; say(c1, kind === "vsav" ? "Bon courage !" : "Bon rétablissement !", 2); yield 1.2; c1.pose = "idle"; crew.forEach((c) => (c.doing = "retourne à son véhicule"));
    // Retour dehors : on désinfecte le brancard, on le range, on repart.
    yield* drive(G, { n: "outN", h: N, in: [[bay.x, 60]] }); letGo(c0); crew.slice(1).forEach((c) => { c.follow = null; c.at = { n: "outN", h: O, in: [[c.x, c.y]] }; }); const [wa, wb] = [c0, c1]; wb.doing = "désinfecte le brancard avant de repartir"; yield* go(wb, { n: "outN", h: O, in: [[bay.x + 7, 61]] }); lookAt(wb, G); wb.pose = "wipe"; wb.add = ["spray", "rag"]; wa.pose = "write"; wa.add = ["clipboard"]; yield 5 + 3 * rnd(); wb.add = wa.add = []; wb.pose = wa.pose = "idle";
    G.pusher = c0; c0.pushing = G; G.segs = [{ x: bay.x, y: bay.inside[1], rev: false }]; G.v = 10; yield () => !G.segs.length; G.fading = t; yield .5; dropCart(G); c0.pushing = null; for (const c of crew) { c.fading = t; } yield .6; crew.forEach(kill); v.doors = 0; yield 1.2; v.path = bay.out.map((z) => [...z]); v.through = true; bay.by = null; yield () => !v.path.length; vehs.splice(vehs.indexOf(v), 1);
  }
  const AVPI = AVP;
  function* handover(a, p) { a.doing = "écoute les transmissions pour " + who(p); const G = p.on; yield* go(a, at(G.at.n, N, [G.x + 5, 61 + 8.4])); lookAt(a, p); { const m = due(a, P.TRI_AMB * Math.sqrt(p.info.fe)); prog(p, m); yield* work(a, m * .5, [["listen"], ["talk"]]); yield* work(a, m * .25, [["exam", [], "prend les constantes de " + who(p)]]); measure(p); yield* work(a, m * .25, [["write", ["tablet"], "cote l'urgence de " + who(p)]]); p.prog = null; } a.add = []; a.pose = "idle"; p.grav = p.info.grav; p.trie = true; p.iaoOn = null; const i = handQ.indexOf(p); if (i >= 0) handQ.splice(i, 1); }
  function* slotLife(p) { while (p.slot) { if (!p.brOn) { p.pose = p.sg.hurt ? pick(["lieHurt", "lie"]) : p.sg.sleepy ? "lieSleep" : pick(["lie", "liePhone", "lieSleep"]); p.add = [...p.care, ...(p.pose === "liePhone" ? ["phone"] : [])]; p.doing = "attend un box, couché" + (p.f ? "e" : ""); const w = folk.find((s) => s.role && !s.crew && s.path.length && near(s, p.x, p.y - 20, 16)); if (w && rnd() < .5) { say(p, "S'il vous plaît ?", 2); } } yield 6 + 5 * rnd(); } }

  /* ---------- Ceux qui font tourner la maison ---------- */
  function* manipLife(a, im, k) {
    for (;;) {
      if (im.help) { a.doing = "aide à installer le patient"; yield* go(a, im.foot); a.pose = "lift"; yield () => !im.help; a.pose = "idle"; }
      else if (im.on) { a.doing = k === "scan" ? "lance le scanner" : "prend le cliché"; yield* go(a, im.op); a.pose = "type"; yield () => !im.on || im.help; a.pose = "idle"; }
      else { yield* go(a, im.op); a.pose = pick(["type", "read", "drink"]); a.add = a.pose === "read" ? ["tablet"] : a.pose === "drink" ? ["cup"] : []; a.doing = { type: "archive les images", read: "relit les demandes d'examen", drink: "boit un thé devant ses écrans" }[a.pose]; yield until(() => im.help || im.on, 8 + 5 * rnd()); a.add = []; }
    }
  }
  function* labLife(a) { for (;;) { a.doing = "charge les tubes dans l'automate"; a.held = "one"; a.add = ["tubes"]; yield* go(a, spots.labBench); a.held = null; a.add = []; a.pose = "care"; yield 7; a.doing = "valide les résultats"; yield* go(a, spots.labIn); a.pose = "type"; yield 10; a.doing = "observe une lame au microscope"; a.pose = "exam"; yield 5; a.pose = "idle"; } }
  function* ashLife(a) {
    const B = { model: "mopbucket", x: 0, y: 0, h: 0, on: true }, W_ = { model: "wetsign", x: 0, y: 0, h: .6, on: false }; props.push(B, W_); let i = Math.floor(rnd() * 8);
    for (;;) { const s = spots.mop[i++ % spots.mop.length]; a.doing = "va laver le sol"; a.bucket = B; W_.on = false; yield* go(a, s); a.bucket = null; W_.on = true; W_.x = a.x + 9; W_.y = a.y - 3; a.doing = "lave le sol"; a.add = ["mop"]; a.pose = "mop"; yield 13; a.add = []; a.pose = "idle"; W_.on = false; if (i % 4 === 0) { a.bucket = B; a.doing = "va changer l'eau du seau"; yield* go(a, spots.linen); a.pose = "care"; yield 4; a.pose = "idle"; } }
  }
  function* guardLife(a) {
    for (let i = 0; ; i++) {
      const p = folk.find((q) => q.rowdy && !q.escort);
      if (p) { a.doing = "calme la situation à l'accueil"; yield* go(a, at("h29", N, [43, 121]), 1); lookAt(a, p); a.pose = "talk"; say(a, "On se calme, s'il vous plaît", 3); yield 2; p.escort = a; a.pose = "escort"; a.doing = "raccompagne quelqu'un à la porte"; a.lane = p.lane - 6; yield 3; yield* go(a, at("out", O, [-6, 128])); a.pose = "cross"; yield 4; a.pose = "idle"; continue; }
      const tour = i % 3 === 2; a.doing = tour ? "fait sa ronde dans le hall" : "veille sur l'entrée"; yield* go(a, tour ? spots.guard2 : spots.guard); a.pose = pick(["idle", "cross", "listen"]); yield until(() => folk.some((q) => q.rowdy && !q.escort), 10 + 8 * rnd()); a.pose = "idle";
    }
  }
  function* passer() { const up = rnd() < .5, dog = rnd(), a = person({ look: lookOf(rnd() * 999, { age: dog < .2 ? 9 : dog > .85 ? 80 : 20 + 45 * rnd(), f: rnd() < .5 }), v: 13 + 5 * rnd(), doing: "passe dans la rue" }); if (rnd() < .4) { a.add = ["bag"]; a.held = "bag"; } put(a, { n: "outF", h: 0, in: [[-108, up ? 262 : -62]] }); a.lane = 0; a.fadeIn = t; a.path = [[-108 + 3 * rnd(), up ? -62 : 262]]; yield () => !a.path.length; kill(a); }
  function* carBy() { const down = rnd() < .5, v = veh({ model: "car", through: true, top: 80 + 30 * rnd(), col: pick(["#F4796B", "#5BB7E5", "#FFCB47", "#8FCF7A", "#FFFFFF", "#B7A3E8", "#5D7FC9"]) }); v.x = down ? -92 : -74; v.y = down ? -150 : 330; v.h = down ? S : N; v.vel = v.top; v.path = [[v.x, down ? 330 : -150]]; yield () => !v.path.length; vehs.splice(vehs.indexOf(v), 1); }

  /* ---------- Les événements ---------- */
  const fmt = (m) => { m = Math.max(0, Math.round(m)); return m < 60 ? `${m} min` : `${Math.floor(m / 60)} h ${String(m % 60).padStart(2, "0")}`; };
  const hm = (m) => { m = ((Math.round(m) % 1440) + 1440) % 1440; return `${String(Math.floor(m / 60)).padStart(2, "0")}:${String(m % 60).padStart(2, "0")}`; };
  const mult = (tt, known = false) => evs.reduce((m, e) => (e.f && tt >= e.t && tt < e.end && (!known || e.ann <= clock) ? m * e.f : m), 1);
  const rollDay = (d) => {
    const b = d * 1440; if (d === 0 && !evs.length) { evs.push({ kind: "avp", t: b + 18 * 60 + 40, ann: b + 18 * 60 + 5, n: 4, seed: 4242 }); return; }
    if (rnd() < .12) { const tt = b + (9 + rnd() * 13) * 60; evs.push({ kind: "avp", t: tt, ann: tt - 35, n: 3 + Math.floor(rnd() * 3), seed: Math.floor(rnd() * 1e6) }); }
    if (rnd() < .04) { const tt = b + (6 + rnd() * 10) * 60; evs.push({ kind: "flu", t: tt, ann: tt, end: tt + (24 + rnd() * 24) * 60, f: 1.3 }); }
    if (rnd() < .05) { const tt = b + (12 + rnd() * 6) * 60; evs.push({ kind: "near", t: tt, ann: tt - 60, end: tt + 480, f: 1.2 }); }
  };
  let onEvent = () => {};
  const events = () => {
    const d = Math.floor(clock / 1440); if (d !== day) { day = d; for (const dd of [d, d + 1]) if (!rolled.has(dd)) { rolled.add(dd); rollDay(dd); } }
    for (const e of evs) {
      if (!e.said && clock >= e.ann) { e.said = true; toast(e.kind === "avp" ? `SAMU : accident de la route, ${e.n} victimes, arrivée vers ${hm(e.t)}.` : e.kind === "flu" ? `Épidémie de grippe : +30 % d'arrivées jusqu'à ${hm(e.end)}.` : `Les urgences voisines ferment de ${hm(e.t)} à ${hm(e.end)} : +20 % d'arrivées.`, "ev"); onEvent(e); }
      if (e.kind === "avp" && !e.sent && clock >= e.t) { e.sent = true; for (const v of victims(e.seed, e.t, e.n)) ambQ.push({ t: v.t, info: v }); ambQ.sort((a, b) => a.t - b.t); }
    }
    evs = evs.filter((e) => (e.end || e.t) > clock - 1440);
  };
  const releaseBeds = () => { const h = Math.floor(clock / 60); if (relT.h !== h) { relT = []; relT.h = h; const n = bedsAt(h * 60); for (let i = 0; i < n; i++) relT.push(h * 60 + (i + .5) * 60 / n); } while (relT.length && clock >= relT[0]) { relT.shift(); aval = Math.min(P.AVAL_MAX, aval + 1); serveAval(); } };

  /* ---------- La scène de départ : le service tourne déjà ---------- */
  const populate = () => {
    for (const v of Object.values(spots)) for (const q of [v, ...(Array.isArray(v) ? v : [])]) if (q.in) q.by = null;
    for (const q of [...L.seats, ...L.stands]) q.who = null; for (const im of Object.values(L.imaging)) { im.busy = im.on = null; im.help = false; } for (const q of [...L.amb.bays, ...L.amb.hold, ...HANDS]) q.by = null; L.lift.busy = null; L.lift.shut = false; L.platre.who = null;
    for (const pl of L.places) { pl.who = null; pl.dirty = false; pl.cleaning = null; if (pl.cart) { pl.cartOf = cart("stretcher", pl.cart, pl.cart); } }
    for (const s of L.slots) { s.who = null; s.cart = cart("stretcher", s.loc, s.loc); }
    for (const c of L.chairs) c.cart = cart("wheelchair", c.loc, c.loc);
    for (const role of PEOPLE) for (let i = 0; i < sched[role][hourOf(clock)]; i++) hire(role, true);
    for (let i = 0; i < 3; i++) { const a = staff("as", spots.poste[3 + i]); run(staffLife(a, JOBS.as)); }
    spots.adm.forEach((q, i) => { const a = staff("adm", { n: "h29", h: S, in: [[q.x, q.y]] }); run(admLife(a, i)); });
    run(manipLife(staff("manip", L.imaging.radio.op), L.imaging.radio, "radio")); run(manipLife(staff("manip", L.imaging.scan.op), L.imaging.scan, "scan")); run(labLife(staff("lab", spots.labBench))); run(ashLife(staff("ash", spots.linen))); run(guardLife(staff("guard", spots.guard)));
    L.places.forEach((pl, i) => {
      if (pl.kind === "uhcd" || [1, 5, 9].includes(i)) return; let info; for (let k = 0; k < 900; k++) { info = trace(rnd, pl.kind === "sauv"); if (areaOf(info) === pl.kind && info.motif !== 19 && info.motif !== 18) break; } info.radio = info.scan = false;
      const p = patient(info, { st: "in", grav: info.grav, seen: true, examined: true, ideDone: true, c0: clock - 40 - 60 * rnd(), stable: true, reg: true }); p.arr0 = p.c0; measure(p); if (p.vit.pain >= 4) give(p, "pain", "Paracétamol 1 g"); if (info.grav > 1) firstCare(p); p.place = pl; pl.who = p; p.at = pl.pat; if (p.sg.iao?.includes("sling")) { p.care.push("sling"); }
      if (pl.kind === "cc") { [p.x, p.y] = pl.sit; p.h = p.face = S; p.sitting = true; p.seatZ = 5.6; p.pose = "sit"; } else { p.gown = info.grav > 1; p.cover = true; p.drip = info.grav > 1; p.monitor = true; ride(pl.cartOf, p); } p.inBed = true; if (info.bio) p.labAt = clock + 50 * rnd(); run(bedLife(p));
    });
    nextArrival = clock + 1; nextAmb = clock + 5; nextCar = 4; nextWalker = 2;
  };

  /* ---------- Le temps ---------- */
  let liveT = 0;
  const tick = (dt) => {
    const c0 = clock; t += dt; clock += dt * MIN; events(); releaseBeds();
    const lam = P.LAMBDA[hourOf(clock)] * P.WEEK[dayOf(clock)] * mult(clock) / 60;
    if (clock > nextArrival) { run(walkIn()); nextArrival = clock + Math.min(90, expo(lam * (1 - P.AMB))); }
    if (clock > nextAmb) { ambQ.push({ t: clock, info: trace(rnd, true) }); nextAmb = clock + Math.min(240, expo(lam * P.AMB)); }
    if (ambQ.length && ambQ[0].t <= clock && vehs.filter((v) => v.model !== "car" && !v.through).length < 4) run(rescue(ambQ.shift()));
    if (t > nextCar) { if (vehs.length < 5) run(carBy()); nextCar = t + 7 + 14 * rnd(); } if (t > nextWalker) { run(passer()); nextWalker = t + 9 + 16 * rnd(); }
    staffing(); callPlaces();
    // Le corps de chacun suit son cours ; certains s'aggravent en attendant, d'autres au contraire vont mieux.
    if ((liveT += clock - c0) > .5) { for (const p of folk) if (p.pt) { live(p.vit, liveT); if (p.vit.worse < .4 && !p.seen && p.grav && p.info.worsen < clock - p.c0) { p.vit.worse = .4; if (p.st === "wait" && !p.place) { p.sick = true; ds.late++; } } if (p.monitor && (p.inBed || p.away)) measure(p); } liveT = 0; } for (const p of folk) if (p.pt && p.inBed && !p.done) check(p);
    for (const k of tasks) stepTask(k); for (let i = tasks.length - 1; i >= 0; i--) if (tasks[i].done) tasks.splice(i, 1);
    for (const G of carts) stepCart(G, dt); for (const v of vehs) stepVeh(v, dt);
    for (const a of folk) {
      if (a.follow) { const { G, f, s } = a.follow, c = Math.cos(G.h), n = Math.sin(G.h), tx = G.x + c * f - n * s, ty = G.y + n * f + c * s, k = Math.min(1, 7 * dt); const ox = a.x, oy = a.y; a.x += (tx - a.x) * k; a.y += (ty - a.y) * k; if (Math.hypot(a.x - ox, a.y - oy) > .12 * dt * 60 * .5) a.face = Math.atan2(a.y - oy, a.x - ox); else if (!G.segs.length) a.face = Math.atan2(G.y - a.y, G.x - a.x); }
      else if (a.path.length && !a.pushing) {
        let sp = a.v * (a.hurry ? 1.45 : 1); const [nx, ny] = a.path[0], nd = Math.hypot(nx - a.x, ny - a.y) || 1, ux = (nx - a.x) / nd, uy = (ny - a.y) / nd;
        // On ne se marche pas dessus : on ralentit derrière quelqu'un qui va dans le même sens.
        for (const q of folk) { if (q === a || !q.path.length || q.id > a.id || q.hidden) continue; const ax = q.x - a.x, ay = q.y - a.y, f = ax * ux + ay * uy; if (f > 0 && f < 6 && Math.abs(ax * uy - ay * ux) < 3) { sp *= f < 4 ? .25 : .65; break; } }
        let s = sp * dt; while (s > 0 && a.path.length) { const [tx, ty] = a.path[0], dx = tx - a.x, dy = ty - a.y, dd = Math.hypot(dx, dy); if (dd > .02) a.dirH = Math.atan2(dy, dx); if (dd <= s) { a.x = tx; a.y = ty; a.path.shift(); s -= dd; } else { a.x += dx / dd * s; a.y += dy / dd * s; s = 0; } }
        if (a.dirH != null) { const d = wrap(a.dirH - a.h); a.h += Math.sign(d) * Math.min(Math.abs(d), 9 * dt); }
      }
      if (a.face != null && !a.path.length && !a.pushing && !a.gliding && !a.on) { const d = wrap(a.face - a.h); a.h += Math.sign(d) * Math.min(Math.abs(d), 6 * dt); }
      if (a.bucket) { a.bucket.x += (a.x - Math.cos(a.h) * 6 - a.bucket.x) * Math.min(1, 8 * dt); a.bucket.y += (a.y - Math.sin(a.h) * 6 - a.bucket.y) * Math.min(1, 8 * dt); }
      if (a.pt) a.long = !a.seen && a.st !== "psa" && clock - a.c0 > (a.grav ? P.TARGET[a.grav] : 30);
    }
    // Les portes s'ouvrent quand quelqu'un approche.
    for (const d of L.doors) { let o = 0; if (d.lift) o = L.lift.shut ? 0 : carts.some((G) => !G.hidden && dist(G.x, G.y, d.x, d.y) < 26 && G.pusher) ? 1 : 0; else { const w = d.w * .5 + 1; for (const list of [folk, carts]) for (const a of list) { if (a.hidden) continue; const ax = Math.abs(a.x - d.x), ay = Math.abs(a.y - d.y); if (d.ax === "x" ? ax < w && ay < 13 : ay < w && ax < 13) { o = 1; break; } } } d.o += (o - d.o) * Math.min(1, (o ? 7 : 3.5) * dt); }
    // L'attente : la moyenne des patients vus ces deux dernières heures ; ceux qui attendent encore la tirent vers le haut.
    let sum = 0, cnt = 0; for (let i = waits.length - 1; i >= 0 && (clock - waits[i].c < 120 || cnt < 3); i--) { sum += waits[i].w; cnt++; } const avg = cnt ? sum / cnt : 0;
    for (const p of folk) if (p.pt && !p.seen && p.c0 < clock && clock - p.c0 > avg && p.st !== "psa") { sum += clock - p.c0; cnt++; } const target = cnt ? sum / cnt : 10; waitAvg += (target - waitAvg) * Math.min(1, dt * 1.2);
    if (hourOf(clock) !== hourOf(c0)) { ds.cost += PEOPLE.concat("uhcd").reduce((s, r) => s + sched[r][hourOf(c0)] * P.COST[r], 0); if (waitAvg > ds.worst) { ds.worst = waitAvg; ds.worstH = hourOf(c0); } }
    return Math.floor((clock - 480) / 1440) !== Math.floor((c0 - 480) / 1440);
  };

  // Ce que la scène sait du service, dans les termes du moteur de Pouls.
  const snapshot = () => {
    const init = { tri: [], wait: [], placed: [], uhcd: [], uhcdOut: [], docs: [], ides: [], iaos: [], brs: [], aval }, rem = (v) => Math.max(1, v - clock);
    for (const a of folk) {
      if (["doc", "ide", "br"].includes(a.role) && a.busy && a.jobEnd) init[a.role + "s"].push(rem(a.jobEnd)); if (a.role === "iao" && a.busy) init.iaos.push(6);
      if (!a.pt || a.st === "out" || a.st === "psa" || a.st === "getup" || a.st === "ride") continue; const p = { t: a.c0, ...a.info };
      if (["q", "triQ", "tri", "amb", "hand"].includes(a.st) && !a.place) { (a.st === "amb" || a.st === "hand" ? init.wait : init.tri).push(p); continue; } if (!a.place) { init.wait.push(p); continue; }
      if (a.place.kind === "uhcd") { if (a.brOn) init.uhcdOut.push(10); else init.uhcd.push(p); continue; }
      const s = { ...p, area: a.place.kind, examined: !!a.examined, ideDone: !!a.ideDone, img: a.img.slice().map((k) => (k === "radio" && a.info.grav <= 2 ? "radioW" : k)), synDone: !!a.synDone, careDone: !!a.careDone };
      if (!a.inBed && !a.away) s.walkIn = 5; else if (a.done) { if (a.careQ || a.careOn) s.careIn = a.careOn ? 8 : CARE[a.info.motif][0] + 8; else if (a.waitAval) s.waitAval = true; else s.gone = 12; if (a.uhcdTo) init.uhcd.push(p); }
      else { if (a.docOn) { if (a.examined) s.synIn = rem(a.docEnd || clock + 8); else s.examIn = rem(a.docEnd || clock + 12); } if (a.ideOn && !a.ideDone) s.ideIn = rem(a.ideEnd || clock + 8); if (a.labAt != null) s.labIn = a.labAt - clock; if (a.readAt > clock) s.readIn = a.readAt - clock; if (a.avisAt != null) { if (a.avisAt > clock) s.avisIn = a.avisAt - clock; else s.avisDone = true; } if (a.bedAt != null) s.found = true; if (a.imgOn) s.imgIn = rem(a.imgEnd || clock + 15); }
      init.placed.push(s);
    }
    if (L.imaging.scan.busy) init.scan = 10; if (L.imaging.radio.busy) init.radio = 8; return init;
  };

  populate();
  return {
    folk, carts, vehs, props, meter, tick, snapshot, who, fmt, hm, serveAval, newDay: () => { const d = ds; ds = newDay(); return d; },
    get t() { return t; }, get clock() { return clock; }, get day() { return dayOf(clock); }, get rate() { return MIN; }, set rate(v) { MIN = v; }, get sched() { return sched; }, set sched(v) { sched = v; }, get waitAvg() { return waitAvg; }, get aval() { return aval; }, get avalQ() { return avalQ; }, get log() { return log; }, get ds() { return ds; }, get evs() { return evs; }, get calling() { return calling && t < calling.until ? calling.text : null; },
    set onEvent(f) { onEvent = f; }, tasks, run, rescue, walkIn,
    known: () => ({ mult: (tt) => mult(tt, true), batch: evs.filter((e) => e.kind === "avp" && e.said && !e.sent).map((e) => ({ t: e.t, n: e.n, seed: e.seed })) }),
  };
};
