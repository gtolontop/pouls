// Pouls, le moteur : une simulation à événements du même service que le hero, sans dessin.
// Elle rejoue les heures qui viennent avec l'équipe prévue, puis avec chaque changement d'équipe
// possible, sur les mêmes patients tirés au sort, et garde celui qui fait gagner le plus pour son coût.
// Toutes les durées sont en minutes d'horloge.

export const P = {
  BEDS: 6,
  TRI: 5,             // tri à l'accueil, par l'infirmière d'accueil
  // Les trajets sont ceux mesurés dans le plan du hero, à pied, d'un bout du service à l'autre.
  WALK: 16,           // du siège au box
  OUT: 2,             // le patient se lève et libère le box
  DOCWALK: 6,         // le médecin rejoint le box
  EXAM: 16,           // examen par le médecin (moyenne)
  RES: 18,            // attente des résultats, au box
  SCAN: 12,           // l'examen au scanner
  SCAN_TRIP: 53,      // brancardier : chercher le patient, l'amener au scanner, le ramener, revenir
  HOSP_TRIP: 31,      // brancardier : chercher le patient, l'amener à l'ascenseur, revenir
  AWAY: 12,           // le temps de monter le patient à l'étage
  P_SCAN: .25, P_HOSP: .2, P_HOSP_SCAN: .35, AMB: .14,
  GRAV: [0, .34, .45, .18, .03],       // 1 vert, 2 jaune, 3 orange, 4 rouge
  TARGET: [0, 120, 60, 20, 5],         // délai visé avant le médecin, par gravité
  COST: { doc: 100, iao: 50, br: 35 }, // euros de l'heure
  MIN_STAFF: { doc: 1, iao: 1, br: 1 },
  // Arrivées par heure, de 0 h à 23 h : creux la nuit, pic en fin de journée.
  LAMBDA: [1.5, 1.2, 1, .9, .8, .9, 1.2, 1.8, 2.6, 3.2, 3.6, 3.7, 3.5, 3.2, 3.2, 3.3, 3.5, 3.8, 4, 4, 3.6, 3.1, 2.5, 1.9],
};

// L'équipe d'un service ordinaire : un médecin de moins le soir, quand les arrivées culminent.
export const SCHED = () => ({
  doc: Array.from({ length: 24 }, (_, h) => (h >= 8 && h < 20 ? 2 : 1)),
  iao: Array(24).fill(1),
  br: Array.from({ length: 24 }, (_, h) => (h >= 7 ? 2 : 1)),
});

export const ROLES = ["doc", "iao", "br"];
export const hourOf = (t) => ((Math.floor(t / 60) % 24) + 24) % 24;

export const rng = (seed) => () => {
  seed = (seed + 0x6D2B79F5) | 0;
  let x = Math.imul(seed ^ (seed >>> 15), 1 | seed);
  x = (x + Math.imul(x ^ (x >>> 7), 61 | x)) ^ x;
  return ((x ^ (x >>> 14)) >>> 0) / 4294967296;
};

export const gravOf = (u) => { let a = 0; for (let g = 1; g <= 4; g++) { a += P.GRAV[g]; if (u < a) return g; } return 4; };

// Le parcours d'un patient, tiré au sort une fois pour toutes : il est le même dans chaque scénario.
export const draw = (r, amb) => {
  const p = { amb, grav: amb ? (r() < .25 ? 4 : 3) : gravOf(r()), fe: .6 + .8 * r(), fr: .6 + .8 * r(), scan: r() < P.P_SCAN };
  p.hosp = r() < (p.scan ? P.P_HOSP_SCAN : P.P_HOSP) || (p.grav === 4 && r() < .6);
  return p;
};

// Les arrivées entre t0 et t1 : un processus de Poisson dont le débit suit l'heure.
export const arrivals = (seed, t0, t1, scale = 1) => {
  const r = rng(seed), top = Math.max(...P.LAMBDA) * scale / 60, out = [];
  let t = t0;
  for (;;) {
    t -= Math.log(1 - r()) / top;
    if (t >= t1) return out;
    if (r() * top < P.LAMBDA[hourOf(t)] * scale / 60) out.push({ t, ...draw(r, r() < P.AMB) });
  }
};

// Une file de priorité minuscule : le plus grave d'abord, puis le plus ancien.
const pick = (q) => { let b = 0; for (let i = 1; i < q.length; i++) if (q[i].grav > q[b].grav || (q[i].grav === q[b].grav && q[i].t < q[b].t)) b = i; return q.splice(b, 1)[0]; };

/**
 * Rejoue le service de t0 à tEnd.
 * init : ce qui est déjà là. tri, box, doc : patients { t, grav, ... } à l'accueil, au siège, au box sans médecin.
 *        beds, docs, brs : minutes restantes des lits, médecins et brancardiers déjà occupés.
 * Rend la liste des patients vus (ou encore en attente à tEnd), chacun avec son attente avant le médecin.
 */
export const run = (arr, sched, init, t0, tEnd) => {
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
  let now = t0, beds = P.BEDS, scanBusy = false;
  const busy = { doc: 0, iao: 0, br: 0 }, cap = (k) => sched[k][hourOf(now)];
  const triQ = [], boxQ = [], docQ = [], brQ = [], seen = [];

  const done = (p) => { if (p.hosp) { brQ.push({ p, kind: "hosp" }); } else at(now + P.OUT, () => { beds++; }); };
  const go = () => {
    for (let moved = true; moved;) {
      moved = false;
      while (triQ.length && busy.iao < cap("iao")) {
        const p = triQ.shift(); busy.iao++; moved = true;
        at(now + P.TRI, () => { busy.iao--; boxQ.push(p); });
      }
      while (boxQ.length && beds > 0) {
        const p = pick(boxQ); beds--; moved = true;
        at(now + P.WALK, () => docQ.push(p));
      }
      while (docQ.length && busy.doc < cap("doc")) {
        const p = pick(docQ); busy.doc++; moved = true;
        p.wait = now + P.DOCWALK - p.t; seen.push(p);
        at(now + P.DOCWALK + P.EXAM * p.fe, () => {
          busy.doc--;
          if (p.scan) brQ.push({ p, kind: "scan" }); else at(now + P.RES * p.fr, () => done(p));
        });
      }
      for (let i = 0; i < brQ.length && busy.br < cap("br");) {
        const j = brQ[i];
        if (j.kind === "scan" && scanBusy) { i++; continue; }
        brQ.splice(i, 1); busy.br++; moved = true;
        if (j.kind === "scan") {
          scanBusy = true;
          at(now + P.SCAN_TRIP / 2 + P.SCAN, () => { scanBusy = false; });
          at(now + P.SCAN_TRIP * .75 + P.SCAN, () => at(now + P.RES * j.p.fr, () => done({ ...j.p, scan: false })));
          at(now + P.SCAN_TRIP + P.SCAN, () => { busy.br--; });
        } else {
          at(now + P.HOSP_TRIP * .35, () => { beds++; });
          at(now + P.HOSP_TRIP + P.AWAY, () => { busy.br--; });
        }
      }
    }
  };

  // Ce qui est déjà en cours.
  for (const p of init.tri || []) triQ.push({ ...p });
  for (const p of init.box || []) boxQ.push({ ...p });
  for (const p of init.doc || []) { docQ.push({ ...p }); beds--; }
  for (const rem of init.beds || []) { beds--; at(t0 + rem, () => { beds++; }); }
  for (const rem of init.docs || []) { busy.doc++; at(t0 + rem, () => { busy.doc--; }); }
  for (const rem of init.brs || []) { busy.br++; at(t0 + rem, () => { busy.br--; }); }
  for (const p of arr) at(p.t, () => { const q = { ...p }; if (q.amb) boxQ.push(q); else triQ.push(q); });
  for (let h = Math.ceil(t0 / 60) * 60; h < tEnd; h += 60) at(h, () => {});

  go();
  while (ev.length) {
    const [t, , f] = next();
    if (t > tEnd) break;
    now = t; f(); go();
  }
  // Ceux qui attendent encore à la fin comptent avec l'attente déjà faite.
  for (const q of [triQ, boxQ, docQ]) for (const p of q) { p.wait = tEnd - p.t; p.open = true; seen.push(p); }
  return seen;
};

/**
 * Le conseil : chaque renfort ou retrait d'une personne sur une plage horaire, essayé sur les mêmes
 * patients que l'équipe prévue. Rend le meilleur, ou null si l'équipe prévue est la bonne.
 */
export const advise = ({ now, sched, init, seeds = 6, horizon = 12 * 60 }) => {
  const t0 = now, tArr = now + horizon, tEnd = tArr + 3 * 60;
  const runs = [];
  for (let s = 0; s < seeds; s++) {
    const arr = arrivals(1000 + s * 7919 + Math.floor(now), t0, tArr);
    // Les patients déjà là reçoivent leur parcours du même tirage, pour que chaque scénario les voie pareils.
    const r = rng(77 + s), fill = (p) => ({ ...draw(r, !!p.amb), ...p });
    const ini = { ...init, tri: (init.tri || []).map(fill), box: (init.box || []).map(fill), doc: (init.doc || []).map(fill) };
    runs.push({ arr, ini, base: run(arr, sched, ini, t0, tEnd) });
  }
  const mean = (list, a, b) => { let s = 0, c = 0; for (const p of list) if (p.t >= a && p.t < b) { s += p.wait; c++; } return c ? s / c : 0; };
  const total = (list) => list.reduce((s, p) => s + p.wait, 0);
  const h0 = Math.ceil((now - 20) / 60);
  let best = null;
  for (const role of ROLES) for (let start = h0; start < h0 + 9; start++) for (const len of [2, 3, 4, 6]) for (const d of [1, -1]) {
    const hours = Array.from({ length: len }, (_, i) => start + i);
    if (d < 0 && hours.some((h) => sched[role][((h % 24) + 24) % 24] - 1 < P.MIN_STAFF[role])) continue;
    const alt = { ...sched, [role]: sched[role].slice() };
    for (const h of hours) alt[role][((h % 24) + 24) % 24] += d;
    const a = start * 60, b = (start + len) * 60 + 60;
    let saved = 0, bw = 0, cw = 0;
    for (const R of runs) {
      const c = run(R.arr, alt, R.ini, t0, tEnd);
      saved += total(R.base) - total(c);
      bw += mean(R.base, a, b); cw += mean(c, a, b);
    }
    saved /= seeds; bw /= seeds; cw /= seeds;
    const gain = bw - cw;
    const cost = d * len * P.COST[role], score = saved - cost;
    const ok = d > 0 ? gain >= 8 && saved > 120 : gain >= -3;
    if (ok && score > 60 && (!best || score > best.score)) best = { role, d, start, len, gain, saved, cost, score, baseW: bw, candW: cw, sched: alt };
  }
  const base = runs.reduce((s, R) => s + mean(R.base, t0, tArr), 0) / seeds;
  return { best, base };
};
