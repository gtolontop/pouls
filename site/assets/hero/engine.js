// Pouls, le moteur : une simulation à événements du même service que le hero, sans dessin.
// Elle rejoue les heures qui viennent avec l'équipe prévue, puis avec chaque changement d'équipe
// possible, sur les mêmes patients tirés au sort, et garde celui qui fait gagner le plus pour son coût.
// Toutes les durées sont en minutes d'horloge.

import { P, MOTIFS, AVP, CARE, SEXE, dayOf } from "./data.js";
export { P, MOTIFS, AVP, CARE };

// L'équipe d'un service de cette taille : douze heures de garde, relève à 7 h et 19 h pour les soignants, à 8 h et 20 h pour
// les médecins. Un deuxième médecin en journée et en soirée, l'UHCD fermée. [H]
export const SCHED = () => ({
  doc: Array.from({ length: 24 }, (_, h) => (h >= 9 && h < 23 ? 2 : 1)),
  ide: Array.from({ length: 24 }, (_, h) => (h >= 10 && h < 22 ? 2 : 1)),
  iao: Array(24).fill(1),
  br: Array.from({ length: 24 }, (_, h) => (h >= 8 && h < 20 ? 2 : 1)),
  uhcd: Array(24).fill(0),
});

// Il y a des jours avec et des jours sans : d'un jour à l'autre, les étages libèrent de 40 % de lits en moins à 40 % en plus. [H]
export const bedTension = (t) => 1 + .4 * Math.sin(Math.floor(t / 1440) * 2.399);
// Combien de lits l'heure qui commence à h (en minutes) libère : la moyenne, arrondie au hasard mais toujours pareil pour une heure donnée.
export const bedsAt = (h) => Math.floor(P.AVAL[hourOf(h)] * P.WEEK_BEDS[dayOf(h)] * bedTension(h) + (Math.sin(h * 12.9898) * 43758.5453 % 1 + 1) % 1);
export const ROLES = ["doc", "ide", "iao", "br", "uhcd"];
export const hourOf = (t) => ((Math.floor(t / 60) % 24) + 24) % 24;

export const rng = (seed) => () => {
  seed = (seed + 0x6D2B79F5) | 0;
  let x = Math.imul(seed ^ (seed >>> 15), 1 | seed);
  x = (x + Math.imul(x ^ (x >>> 7), 61 | x)) ^ x;
  return ((x ^ (x >>> 14)) >>> 0) / 4294967296;
};

const choose = (u, ws) => { const s = ws.reduce((a, b) => a + b, 0); let a = 0; for (let i = 0; i < ws.length; i++) { a += ws[i] / s; if (u < a) return i; } return ws.length - 1; };
const W_WALK = MOTIFS.map((m) => m[1]), W_AMB = MOTIFS.map((m) => m[2]);
const LETTERS = "ABCDEFGHJKLMNPRSTV";

// Le patient, tiré au sort une fois pour toutes : il est le même dans chaque scénario.
// Toujours vingt tirages, dans le même ordre, pour que les scénarios restent alignés.
// Les durées suivent une loi log-normale : beaucoup de gestes courts, quelques-uns très longs.
const z = (u) => Math.log(Math.max(.004, Math.min(.996, u)) / (1 - Math.max(.004, Math.min(.996, u)))) / 1.702, logn = (u, sd) => Math.exp(sd * z(u));
const ageOf = ([a, m, b], u) => a + (b - a) * u ** (Math.log((m - a) / (b - a)) / Math.log(.5));
export const draw = (r, amb, motif = -1) => {
  const u = Array.from({ length: 20 }, r);
  const mi = motif >= 0 ? motif : choose(u[0], amb ? W_AMB : W_WALK), m = MOTIFS[mi];
  const grav = choose(u[1], m[3]) + 1, age = Math.round(ageOf(m[4], u[2])), old = age > 75 ? 1.25 : age < 15 ? .45 : 1, k = [0, .6, 1.12, 1.3, 1.5][grav];
  const p = {
    amb, motif: mi, grav, age, f: SEXE[mi] != null ? !!SEXE[mi] : u[3] < .5, ini: LETTERS[Math.floor(u[4] * LETTERS.length)],
    bio: u[5] < m[5] * old * k * 1.06, ecg: u[6] < m[6] * old, radio: u[7] < m[7] * (grav > 1 ? 1.05 : .9), scan: u[8] < m[8] * old * k * 1.17, avis: u[13] < m[9] * k,
    hosp: u[9] < m[10] * (age > 75 ? 1.3 : age < 15 ? .5 : 1) * [0, .72, 1.36, 1.06, 2.4][grav],
    fe: logn(u[10], .35), fr: logn(u[11], .35), uTri: u[14],
    // Combien de temps il attendra avant de repartir sans avoir vu de médecin.
    patience: amb || grav > 2 ? Infinity : (grav === 1 ? 185 : 330) * logn(u[12], .55),
    // Un cas léger peut être réorienté vers la médecine de ville dès le tri ; un autre s'aggrave en attendant.
    reo: !amb && grav === 1 && u[15] < P.REO, worsen: grav > 1 && grav < 4 && u[16] < .05 ? 25 + 150 * u[17] : Infinity,
  };
  if (grav === 1 && motif < 0 && amb) p.grav = 2;
  return p;
};
export const tests = (p) => p.bio || p.radio || p.scan;
// Le circuit court : les cas légers sans prise de sang, sans scanner, qui rentreront chez eux.
export const areaOf = (p) => (p.grav === 4 ? "sauv" : p.grav === 1 && !p.bio && !p.scan && !p.hosp ? "cc" : "box");

/**
 * Les arrivées entre t0 et t1 : un processus de Poisson dont le débit suit l'heure.
 * mult(t) : un facteur sur le débit (une épidémie, un service voisin fermé) ; au plus 2.
 */
export const arrivals = (seed, t0, t1, mult = null) => {
  const r = rng(seed), top = Math.max(...P.LAMBDA) * 2 / 60, out = [];
  let t = t0;
  for (;;) {
    t -= Math.log(1 - r()) / top;
    if (t >= t1) return out;
    const lam = P.LAMBDA[hourOf(t)] * P.WEEK[dayOf(t)] * (mult ? mult(t) : 1) / 60;
    const keep = r() * top < lam, amb = r() < P.AMB;
    const p = draw(r, amb);
    if (keep) out.push({ t, ...p });
  }
};
// Les victimes d'un accident annoncé par le SAMU : elles arrivent en ambulance, l'une après l'autre.
export const victims = (seed, t, n) => {
  const r = rng(seed), out = [];
  for (let i = 0; i < n; i++) out.push({ t: t + i * 9 + 6 * r(), ...draw(r, true, AVP) });
  return out;
};

// Les priorités. Médecin : le déchocage, les orange, les synthèses (des box qui se libèrent), les jaunes, les verts.
const docKey = (j) => (j.p.area === "sauv" ? 0 : j.k === "syn" ? 2 : j.p.grav === 3 ? 1 : j.p.grav === 2 ? 3 : 4);
const better = (a, b, key) => key(a) < key(b) || (key(a) === key(b) && a.p.t < b.p.t);
const pickBy = (q, key, ok = () => true) => { let b = -1; for (let i = 0; i < q.length; i++) if (ok(q[i]) && (b < 0 || better(q[i], q[b], key))) b = i; return b < 0 ? null : q.splice(b, 1)[0]; };
// La gravité, et l'attente déjà faite : trois quarts d'heure d'attente valent un cran de gravité.
export const AGE = 45;
let NOW = 0;
const gravKey = (j) => -(j.p.grav * AGE + NOW - (j.r ?? j.p.t));
export const pickP = (q) => { let b = 0; const k = (p) => p.grav * AGE + NOW - p.t; for (let i = 1; i < q.length; i++) if (k(q[i]) > k(q[b]) || (k(q[i]) === k(q[b]) && q[i].t < q[b].t)) b = i; return q.splice(b, 1)[0]; };

/**
 * Rejoue le service de t0 à tEnd.
 * init : ce qui est déjà là (voir snapshot dans sim.js) ; les durées restantes y sont relatives à t0.
 * Rend la liste des patients vus (ou encore en attente à tEnd), chacun avec son attente avant le médecin,
 * et ceux partis sans soins.
 */
export const run = (arr, sched, init, t0, tEnd, probe = null) => {
  const ev = []; // tas binaire d'événements [t, n, f]
  let n = 0;
  const at = (t, f) => {
    ev.push([t, n++, f]);
    for (let i = ev.length - 1; i > 0;) { const j = (i - 1) >> 1; if (ev[j][0] < ev[i][0] || (ev[j][0] === ev[i][0] && ev[j][1] < ev[i][1])) break; [ev[i], ev[j]] = [ev[j], ev[i]]; i = j; }
  };
  const next = () => {
    const top = ev[0], last = ev.pop();
    if (ev.length) { ev[0] = last; for (let i = 0; ;) { const l = 2 * i + 1, r = l + 1; let m = i; for (const c of [l, r]) if (c < ev.length && (ev[c][0] < ev[m][0] || (ev[c][0] === ev[m][0] && ev[c][1] < ev[m][1]))) m = c; if (m === i) break; [ev[i], ev[m]] = [ev[m], ev[i]]; i = m; } }
    return top;
  };
  let now = t0, scanBusy = false, radioBusy = false, aval = init.aval ?? 1, uhcdIn = 0;
  const free = { cc: P.CC, box: P.BOX, sauv: P.SAUV };
  const busy = { doc: 0, ide: 0, iao: 0, br: 0 }, cap = (k) => sched[k][hourOf(now)];
  const uhcdCap = () => (sched.uhcd[hourOf(now)] ? P.UHCD : 0);
  const triQ = [], wQ = { cc: [], box: [], sauv: [] }, docQ = [], ideQ = [], brQ = [], avalQ = [], seen = [];

  const enter = (p) => {
    let a = areaOf(p);
    wQ[a].push(p);
    if (p.worsen < Infinity) at(p.t + p.worsen, () => { const i = wQ[a].indexOf(p); if (i < 0) return; wQ[a].splice(i, 1); p.grav++; p.patience = Infinity; a = areaOf(p); wQ[a].push(p); });
    if (p.patience < Infinity) at(p.t + p.patience, () => {
      const i = wQ[a].indexOf(p);
      if (i < 0 || p.patience === Infinity) return;
      wQ[a].splice(i, 1); p.psa = true; p.wait = p.patience; seen.push(p);
    });
  };
  const place = (p, area) => {
    free[area]--; p.area = area; p.placed = true;
    at(now + (area === "cc" ? P.CCWALK : P.WALK), () => arrive(p));
  };
  const arrive = (p) => {
    docQ.push({ p, k: "exam" });
    if (p.area === "cc") p.ideDone = true; else ideQ.push({ p });
  };
  const imaging = (p) => { if (p.img.length) brQ.push({ r: now, p, k: p.img[0] }); };
  const check = (p) => {
    if (p.done || !p.examined || p.img.length || p.imgOn || !p.ideDone || p.synOn) return;
    if (p.bio && !(p.labAt <= now)) return;
    if (p.readAt > now) return;
    if (p.synDone || !tests(p)) { if (p.avis && !p.avisDone) { if (!p.avisOn) { p.avisOn = true; at(now + P.AVIS * p.fr, () => { p.avisDone = true; check(p); }); } return; } return dispose(p); }
    if (!p.synQ) { p.synQ = true; docQ.push({ p, k: "syn" }); }
  };
  // Le soin (plâtre, points, antalgique...) : une infirmière, avant de partir ou de monter.
  const dispose = (p) => {
    p.done = true;
    if (!p.careDone && !p.hosp) { ideQ.push({ p, k: "care" }); return; }
    if (!p.hosp) { at(now + P.OUT, () => { free[p.area]++; p.outAt = now; }); return; }
    p.decAt ??= now;
    if (!p.found) { at(now + P.FIND * p.fr, () => { p.found = true; dispose(p); }); return; }
    if (p.area === "sauv" || p.grav === 4) brQ.push({ r: now, p, k: "rea" });
    else if (aval > 0) { aval--; brQ.push({ r: now, p, k: "hosp" }); }
    else if (uhcdIn < uhcdCap()) { uhcdIn++; brQ.push({ r: now, p, k: "uhcd" }); }
    else { p.where = "box"; avalQ.push(p); }
  };
  const release = () => {
    aval = Math.min(P.AVAL_MAX, aval + 1);
    // Un lit d'étage se libère : il va au plus ancien qui l'attend, à l'UHCD ou au box.
    while (aval > 0 && avalQ.length) { const p = avalQ.shift(); aval--; brQ.push({ r: now, p, k: p.where === "uhcd" ? "hospU" : "hosp" }); }
  };
  const needs = (k) => (k === "radioW" ? null : "br");

  const go = () => {
    for (let moved = true; moved;) {
      moved = false;
      while (triQ.length && busy.iao < cap("iao")) {
        const i = triQ.findIndex((q) => q.amb), p = triQ.splice(Math.max(0, i), 1)[0]; busy.iao++; moved = true; p.triAt = now;
        at(now + (p.amb ? P.TRI_AMB : P.TRI) * Math.sqrt(p.fe), () => { busy.iao--; p.trieAt = now; if (p.reo) { p.reoriented = true; p.outAt = now; seen.push(p); } else enter(p); });
      }
      // Les places : le déchocage d'abord ; un rouge sans place au déchocage prend un box ; un vert prend un box vide
      // si personne d'autre n'en attend.
      while (wQ.sauv.length && (free.sauv > 0 || free.box > 0)) { const p = wQ.sauv.shift(); place(p, free.sauv > 0 ? "sauv" : "box"); moved = true; }
      while (wQ.box.length && free.box > 0) { place(pickP(wQ.box), "box"); moved = true; }
      while (wQ.cc.length && (free.cc > 0 || (free.box > 1 && !wQ.box.length))) { const p = wQ.cc.shift(); place(p, free.cc > 0 ? "cc" : "box"); moved = true; }
      while (docQ.length && busy.doc < cap("doc")) {
        const j = pickBy(docQ, docKey), p = j.p; busy.doc++; moved = true;
        if (j.k === "exam") {
          p.wait = now + P.DOCWALK - p.t; p.careAt ??= now + P.DOCWALK; seen.push(p);
          at(now + P.DOCWALK + P.EXAM[p.grav] * p.fe, () => {
            busy.doc--; p.examined = true;
            p.img = [];
            if (p.radio) p.img.push(p.grav <= 2 && p.area !== "sauv" ? "radioW" : "radio");
            if (p.scan) p.img.push("scan");
            imaging(p); check(p);
          });
        } else {
          p.synOn = true;
          at(now + P.DOCWALK + P.SYN, () => { busy.doc--; p.synOn = false; p.synDone = true; check(p); });
        }
      }
      while (ideQ.length && busy.ide < cap("ide")) {
        const { p, k } = pickBy(ideQ, (j) => (j.p.area === "sauv" ? 0 : j.k === "care" ? 5.5 - j.p.grav : 5 - j.p.grav)); busy.ide++; moved = true; p.careAt ??= now + P.IDEWALK;
        if (k === "care") { at(now + P.IDEWALK + CARE[p.motif][0], () => { busy.ide--; p.careDone = true; dispose(p); }); continue; }
        at(now + P.IDEWALK + P.INST + (p.ecg ? P.ECG : 0), () => {
          busy.ide--; p.ideDone = true;
          if (p.bio) { p.labAt = now + P.LAB * p.fr; at(p.labAt, () => check(p)); }
          check(p);
        });
      }
      // Ceux qui attendent un lit d'étage dans un box passent à l'UHCD dès qu'un lit s'y libère.
      for (let i = 0; i < avalQ.length && uhcdIn < uhcdCap();) {
        if (avalQ[i].where !== "box") { i++; continue; }
        const p = avalQ.splice(i, 1)[0]; uhcdIn++; brQ.push({ r: now, p, k: "uhcd" }); moved = true;
      }
      for (;;) {
        const j = pickBy(brQ, gravKey, (j) => (needs(j.k) !== "br" || busy.br < cap("br")) && !((j.k === "scan" && scanBusy) || ((j.k === "radio" || j.k === "radioW") && radioBusy)));
        if (!j) break;
        moved = true;
        const p = j.p; if (/^hosp|rea|uhcd/.test(j.k)) p.bedAt ??= now;
        if (needs(j.k) === "br") busy.br++;
        const back = (dur) => at(now + dur, () => { p.imgOn = false; const k = p.img.shift(); p.readAt = Math.max(p.readAt || 0, now + P.READ[k] * p.fr); at(p.readAt, () => check(p)); imaging(p); check(p); });
        if (j.k === "scan") {
          scanBusy = true; p.imgOn = true;
          at(now + P.SCAN_TRIP / 2 + P.SCAN, () => { scanBusy = false; });
          back(P.SCAN_TRIP * .75 + P.SCAN);
          at(now + P.SCAN_TRIP + P.SCAN, () => { busy.br--; });
        } else if (j.k === "radio") {
          radioBusy = true; p.imgOn = true;
          at(now + P.RADIO_TRIP / 2 + P.RADIO, () => { radioBusy = false; });
          back(P.RADIO_TRIP * .75 + P.RADIO);
          at(now + P.RADIO_TRIP + P.RADIO, () => { busy.br--; });
        } else if (j.k === "radioW") {
          radioBusy = true; p.imgOn = true;
          at(now + P.RADIO_WALK / 2 + P.RADIO, () => { radioBusy = false; });
          back(P.RADIO_WALK + P.RADIO);
        } else if (j.k === "uhcd") {
          const area = p.area;
          at(now + P.UHCD_TRIP * .35, () => { free[area]++; p.where = "uhcd"; avalQ.push(p); });
          at(now + P.UHCD_TRIP, () => { busy.br--; });
        } else if (j.k === "hospU") {
          at(now + P.HOSP_TRIP * .5, () => { uhcdIn--; p.outAt = now; });
          at(now + P.HOSP_TRIP + P.AWAY, () => { busy.br--; });
        } else { // hosp, rea : du box (ou du déchocage) à l'ascenseur
          const area = p.area;
          at(now + P.HOSP_TRIP * .5, () => { free[area]++; p.outAt = now; });
          at(now + P.HOSP_TRIP + P.AWAY, () => { busy.br--; });
        }
      }
    }
  };

  // Ce qui est déjà en cours.
  const abs = (v) => (v == null ? v : t0 + Math.max(0, v));
  for (const p of init.tri || []) triQ.push({ ...p });
  for (const p of init.wait || []) { const q = { ...p }; wQ[areaOf(q)].push(q); }
  for (const s of init.placed || []) {
    const p = { ...s, placed: true, img: (s.img || []).slice() };
    free[p.area]--;
    if (s.gone != null) { at(abs(s.gone), () => { free[p.area]++; }); continue; } // déjà parti, le lit se libère bientôt
    if (s.readIn != null) { p.readAt = abs(s.readIn); at(p.readAt, () => check(p)); }
    if (s.avisIn != null) { p.avisOn = true; at(abs(s.avisIn), () => { p.avisDone = true; check(p); }); }
    if (s.labIn != null) { p.labAt = abs(s.labIn); at(p.labAt, () => check(p)); }
    if (s.walkIn != null) { at(abs(s.walkIn), () => arrive(p)); continue; }
    if (s.examIn != null) at(abs(s.examIn), () => { p.examined = true; imaging(p); check(p); });
    else if (!p.examined) docQ.push({ p, k: "exam" });
    if (s.ideIn != null) at(abs(s.ideIn), () => { p.ideDone = true; if (p.bio) { p.labAt = now + P.LAB * p.fr; at(p.labAt, () => check(p)); } check(p); });
    else if (!p.ideDone) ideQ.push({ p });
    if (s.imgIn != null) { p.imgOn = true; at(abs(s.imgIn), () => { p.imgOn = false; p.img.shift(); imaging(p); check(p); }); }
    else if (p.examined && p.img.length) imaging(p);
    if (s.synIn != null) { p.synOn = true; at(abs(s.synIn), () => { p.synOn = false; p.synDone = true; check(p); }); }
    if (s.careIn != null) { p.done = true; at(abs(s.careIn), () => { p.careDone = true; dispose(p); }); }
    else if (s.waitAval) { p.done = true; p.where = "box"; avalQ.push(p); }
    else if (p.examined && s.examIn == null) check(p);
  }
  for (const p of init.uhcd || []) { uhcdIn++; avalQ.push({ ...p, done: true, where: "uhcd" }); }
  for (const rem of init.uhcdOut || []) { uhcdIn++; at(abs(rem), () => { uhcdIn--; }); }
  for (const k of ["doc", "ide", "iao", "br"]) for (const rem of init[k + "s"] || []) { busy[k]++; at(abs(rem), () => { busy[k]--; }); }
  if (init.scan != null) { scanBusy = true; at(abs(init.scan), () => { scanBusy = false; }); }
  if (init.radio != null) { radioBusy = true; at(abs(init.radio), () => { radioBusy = false; }); }
  avalQ.sort((a, b) => a.t - b.t);
  for (const p of arr) at(p.t, () => { const q = { ...p }; if (q.grav === 4) { q.triAt = q.trieAt = p.t; enter(q); } else at(now + P.CALL * q.fr, () => triQ.push(q)); });
  for (let h = Math.ceil(t0 / 60) * 60; h < tEnd; h += 60) {
    const n0 = bedsAt(h);
    for (let i = 0; i < n0; i++) at(h + (i + .5) * 60 / n0, release);
    at(h, () => {});
  }
  if (probe) for (let m = Math.ceil(t0 / 10) * 10; m < tEnd; m += 10) at(m, () => probe({ now, busy: { ...busy }, free: { ...free }, wP: triQ.length + wQ.cc.length + wQ.box.length + wQ.sauv.length, wD: docQ.filter((j) => j.k === "exam").length, wS: docQ.filter((j) => j.k === "syn").length, wI: ideQ.length, wB: brQ.length, av: avalQ.length }));

  NOW = now;
  go();
  while (ev.length) {
    const [t, , f] = next();
    if (t > tEnd) break;
    now = NOW = t; f(); go();
  }
  // Ceux qui attendent encore à la fin comptent avec l'attente déjà faite.
  for (const q of [triQ, wQ.cc, wQ.box, wQ.sauv]) for (const p of q) { p.wait = tEnd - p.t; p.open = true; seen.push(p); }
  for (const j of docQ) if (j.k === "exam" && !seen.includes(j.p)) { j.p.wait = tEnd - j.p.t; j.p.open = true; seen.push(j.p); }
  return seen;
};

// Ce que coûte un patient dans le score : son attente avant le médecin, ou une lourde pénalité s'il est parti.
export const cost = (p) => (p.psa ? P.PSA : p.reoriented ? 0 : p.wait);

/**
 * Le conseil : chaque renfort ou retrait d'une personne (ou l'ouverture de l'UHCD) sur une plage horaire,
 * essayé sur les mêmes patients que l'équipe prévue. Rend le meilleur, ou null si l'équipe prévue est la bonne.
 * Découpé en petites tranches (step) pour ne pas figer le jeu pendant que Pouls réfléchit.
 * events : { mult(t), batch: [{ t, n, seed }] } ce qui est annoncé.
 */
export const prepare = ({ now, sched, init, seeds = 6, horizon = 12 * 60, events = {} }) => {
  const t0 = now, tArr = now + horizon, tEnd = tArr + 3 * 60;
  const runs = [];
  for (let s = 0; s < seeds; s++) {
    const arr = arrivals(1000 + s * 7919 + Math.floor(now), t0, tArr, events.mult);
    for (const b of events.batch || []) if (b.t >= t0 && b.t < tArr) arr.push(...victims(b.seed + s, b.t, b.n));
    arr.sort((a, b) => a.t - b.t);
    runs.push({ arr, base: run(arr, sched, init, t0, tEnd) });
  }
  const mean = (list, a, b) => { let s = 0, c = 0; for (const p of list) if (p.t >= a && p.t < b) { s += cost(p); c++; } return c ? s / c : 0; };
  const total = (list) => list.reduce((s, p) => s + cost(p), 0);
  const psa = (list) => list.reduce((s, p) => s + (p.psa ? 1 : 0), 0);
  const h0 = Math.ceil((now - 20) / 60);
  const cands = [];
  for (const role of ROLES) for (let start = h0; start < h0 + 9; start++) for (const len of [2, 3, 4, 6, 8]) for (const d of [1, -1]) {
    if (role !== "uhcd" && len === 8) continue;
    const hours = Array.from({ length: len }, (_, i) => ((start + i) % 24 + 24) % 24);
    if (hours.some((h) => sched[role][h] + d < P.MIN_STAFF[role] || sched[role][h] + d > P.MAX_STAFF[role])) continue;
    cands.push({ role, start, len, d, hours });
  }
  let i = 0, best = null;
  const step = (k = 20) => {
    for (const end = Math.min(cands.length, i + k); i < end; i++) {
      const { role, start, len, d, hours } = cands[i];
      const alt = { ...sched, [role]: sched[role].slice() };
      for (const h of hours) alt[role][h] += d;
      const a = start * 60, b = (start + len) * 60 + 60;
      let saved = 0, bw = 0, cw = 0, bp = 0, cp = 0;
      for (const R of runs) {
        const c = run(R.arr, alt, init, t0, tEnd);
        saved += total(R.base) - total(c);
        bw += mean(R.base, a, b); cw += mean(c, a, b);
        bp += psa(R.base); cp += psa(c);
      }
      saved /= seeds; bw /= seeds; cw /= seeds; bp /= seeds; cp /= seeds;
      const gain = bw - cw, cost_ = d * len * P.COST[role], score = saved - cost_;
      const ok = d > 0 ? gain >= 8 && saved > 120 : gain >= -3;
      if (ok && score > 60 && (!best || score > best.score)) best = { role, d, start, len, gain, saved, cost: cost_, score, baseW: bw, candW: cw, psaB: bp, psaC: cp, sched: alt };
    }
    return i >= cands.length;
  };
  const result = () => ({ best, base: runs.reduce((s, R) => s + mean(R.base, t0, tArr), 0) / seeds, psa: runs.reduce((s, R) => s + psa(R.base), 0) / seeds });
  return { step, result, size: cands.length };
};
export const advise = (opts) => { const pr = prepare(opts); while (!pr.step(1e9)); return pr.result(); };
