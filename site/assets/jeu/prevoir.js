// Le modèle réduit de Pouls : l'hôpital tel qu'on le connaît maintenant, déroulé quelques dizaines de minutes en avance.
//
// On y met ce que l'écran montre (tâches ouvertes, trajets, box, salles, patients présents), des durées moyennes, et le parcours
// probable de chacun, y compris de ceux que l'on voit arriver de la rue. Aucune arrivée n'y est inventée. Une fois le geste choisi,
// la suite est jouée par une règle simple et rapide (la même valeur que dans pouls.js) ; le coût est l'attente de chacun, qui compte
// de moins en moins à mesure que l'on regarde loin (tau), plus une lourde peine par urgence prise trop tard.
//
// Tout tient dans des tableaux de nombres, alloués une fois : un déroulé prend quelques centièmes de milliseconde.
import { CARE, MOTIFS } from "../hero/data.js";
import { POIDS, LIMITE, POSE, LECTURE, AVISM, DEPART, aPied, soignant, ailleurs, possede, sansScan } from "./moteur.js";
import { rng } from "./hopital.js";
import { poidsDe, presse, reste, pret, gravDe } from "./pouls.js";

const NP = 128, NO = 1024, NS = 32, NL = 640, ROLE = { doc: 0, ide: 1, br: 2, ash: 3 };
const BOX = 0, SAUV = 1, SCAN = 2, IRM = 3, RADIO = 4, LIT = 5, REA = 6, RIEN = 9999, SALLE = { scan: SCAN, irm: IRM, radio: RADIO };
// Le parcours d'un patient, en instructions : faire (une tâche), faire deux choses, attendre, lire les résultats, demander une place, la rendre, quitter la radio à pied.
const FAIRE = 1, DEUX = 2, PAUSE = 3, LIRE = 4, PLACE = 5, REND = 6, SORT = 7, FIN = 0;
const f64 = (n) => new Float64Array(n), i32 = (n) => new Int32Array(n);
// Ce qui ne change pas pendant un déroulé.
const prog = i32(4096), poids = f64(NP), gravite = i32(NP), limite = f64(NP), oRole = i32(NO), oDur = f64(NO), oA = i32(NO), oB = i32(NO), oP = i32(NO), oW = f64(NO), oMate = i32(NO), oVu = i32(NO), oQueue = f64(NO), oBx = f64(NO), oLab = f64(NO), oLu = f64(NO), oDeb = i32(NO), oFin = i32(NO), oBut = f64(NO), oPret = f64(NO), oCle = i32(NO), oVite = i32(NO), oTri = i32(NO), sRole = i32(NS);
// Ce qui change : l'état de départ (a), et sa copie de travail (b).
const etat = () => ({ pc: i32(NP), pend: i32(NP), opn: i32(NP), act: i32(NP), need: i32(NP), qT: f64(NP), cur: f64(NP), lab: f64(NP), lu: f64(NP), vu: i32(NP), box: i32(NP), st: i32(NO), oT: f64(NO), arr: i32(NO), par: i32(NO), libre: i32(NS), ou: i32(NS), suite: i32(NS), dispo: i32(8), ol: [i32(256), i32(256), i32(256), i32(256)], on: i32(4), ht: f64(1024), hk: i32(1024), x: { hn: 0, rate: 0, fb: 0, fl: 0 } }), a = etat(), b = etat();
// Les gestes ne durent jamais pile leur moyenne. On déroule donc la suite plusieurs fois, avec des durées tirées autour d'elle : un envoi
// qui n'est bon que si tout tombe juste ne vaut rien. Ces tirages sont les nôtres, fixes, sans rapport avec ceux de la garde.
const ALEA = (() => { const l = new Float64Array(4096), r = rng(20260); for (let i = 0; i < 4096; i++) l[i] = Math.exp(.32 * Math.sqrt(-2 * Math.log(1 - r())) * Math.cos(2 * Math.PI * r()) - .05); return l; })();
// Les postes de tri : quand chacun sera libre (de travail, puis au départ). APPEL : le suivant s'assoit.
const pW = f64(256), poste = f64(8), poste0 = f64(8), APPEL = 1; let nPostes = 2, nl0 = NL;
const L = new Float32Array(NL * NL), lieux = []; let stamp = 0;
const copier = (np, no, ns) => {
  for (let i = 0; i < np; i++) { b.pc[i] = a.pc[i]; b.pend[i] = a.pend[i]; b.opn[i] = a.opn[i]; b.act[i] = a.act[i]; b.need[i] = a.need[i]; b.qT[i] = a.qT[i]; b.cur[i] = a.cur[i]; b.lab[i] = a.lab[i]; b.lu[i] = a.lu[i]; b.vu[i] = a.vu[i]; b.box[i] = a.box[i]; }
  for (let i = 0; i < no; i++) { b.st[i] = a.st[i]; b.oT[i] = a.oT[i]; b.arr[i] = a.arr[i]; b.par[i] = a.par[i]; }
  for (let i = 0; i < ns; i++) { b.libre[i] = a.libre[i]; b.ou[i] = a.ou[i]; b.suite[i] = a.suite[i]; } for (let i = 0; i < 8; i++) b.dispo[i] = a.dispo[i];
  for (let r = 0; r < 4; r++) { const n = (b.on[r] = a.on[r]); for (let i = 0; i < n; i++) b.ol[r][i] = a.ol[r][i]; } const n = (b.x.hn = a.x.hn); for (let i = 0; i < n; i++) { b.ht[i] = a.ht[i]; b.hk[i] = a.hk[i]; } b.x.rate = a.x.rate; b.x.fb = a.x.fb; b.x.fl = a.x.fl;
};

/** Photographie l'hôpital, puis répond à « et si l'on envoyait celui-ci là ? ». */
export const prevoir = (S, k, roles) => {
  const H = S.H, NOW = S.now, V = [S.V.doc, S.V.ide, S.V.br, S.V.ash], RUN = S.V.run, CART = S.V.cart, HZ = k.hz, lent = S.enPanne("info") ? 1.33 : 1; let np = 0, no = 0, ns = 0, ip = 0, nl = 0; stamp++; L.fill(-1, 0, nl0 * NL); nl0 = NL; let e = a;
  const lieu = (l) => { if (l.li_ === stamp) return l.lj_; l.li_ = stamp; l.lj_ = nl; lieux[nl] = l; return nl < NL - 1 ? nl++ : nl; }, D = (i, j) => { let d = L[i * NL + j]; if (d < 0) d = L[i * NL + j] = L[j * NL + i] = H.length(lieux[i], lieux[j]); return d; };
  const quand = (t, ev) => { const { ht, hk, x } = e; let i = x.hn++; while (i > 0) { const j = (i - 1) >> 1; if (ht[j] <= t) break; ht[i] = ht[j]; hk[i] = hk[j]; i = j; } ht[i] = t; hk[i] = ev; };
  const tire = () => { const { ht, hk, x } = e, ev = hk[0], n = --x.hn, t = ht[n], q = hk[n]; let i = 0; for (;;) { let c = 2 * i + 1; if (c >= n) break; if (c + 1 < n && ht[c + 1] < ht[c]) c++; if (ht[c] >= t) break; ht[i] = ht[c]; hk[i] = hk[c]; i = c; } ht[i] = t; hk[i] = q; return ev; };
  let t = 0, cout = 0, df = 1, tir = 0;
  const maj = (p) => { const w = e.act[p] === 0 && (e.opn[p] > 0 || e.need[p] >= 0) ? poids[p] : 0; e.x.rate += w - e.cur[p]; e.cur[p] = w; };
  const ouvre = (o) => { e.st[o] = 1; e.oT[o] = t; const r = oRole[o]; e.ol[r][e.on[r]++] = o; const p = oP[o]; if (p >= 0) { e.opn[p]++; maj(p); } };
  // Les places : au plus grave, puis au plus ancien, comme dans le moteur.
  const prend = (p, r) => { const d = e.dispo; if (r === BOX) { const g = gravite[p]; if (g === 4 && d[SAUV] > 0) { d[SAUV]--; e.box[p] = SAUV; return true; } if (d[BOX] > 0) { d[BOX]--; e.box[p] = BOX; return true; } if (g === 3 && d[SAUV] > 0) { d[SAUV]--; e.box[p] = SAUV; return true; } return false; } if (d[r] > 0) { d[r]--; return true; } return false; };
  const servir = (r) => { const w = r === SAUV ? BOX : r; for (;;) { let m = -1, mv = -1; for (let p = 0; p < np; p++) if (e.need[p] === w && (r !== SAUV || gravite[p] > 2)) { const v = POIDS[gravite[p]] * 40 + t - e.qT[p]; if (v > mv) { mv = v; m = p; } } if (m < 0 || !prend(m, w)) return; e.need[m] = -1; if (w === BOX) e.x.fb -= POIDS[gravite[m]]; else if (w === LIT) e.x.fl -= POIDS[gravite[m]]; maj(m); avance(m); } };
  const avance = (p) => {
    for (;;) {
      const i = e.pc[p]; switch (prog[i]) {
        case FAIRE: e.pc[p] = i + 2; e.pend[p] = 1; ouvre(prog[i + 1]); return;
        case DEUX: e.pc[p] = i + 3; e.pend[p] = 2; ouvre(prog[i + 1]); ouvre(prog[i + 2]); return;
        case PAUSE: e.pc[p] = i + 2; quand(t + prog[i + 1] / 100, 2048 + p); return;
        case LIRE: { e.pc[p] = i + 1; const f = Math.max(e.lab[p], e.lu[p]); if (f > t) { quand(f, 2048 + p); return; } break; }
        case PLACE: { const r = prog[i + 1]; e.pc[p] = i + 2; if (!prend(p, r)) { e.need[p] = r; e.qT[p] = t; if (r === BOX) e.x.fb += POIDS[gravite[p]]; else if (r === LIT) e.x.fl += POIDS[gravite[p]]; maj(p); return; } break; }
        case REND: { const o = prog[i + 1]; e.pc[p] = i + 2; oFin[o] = 1 + e.box[p]; ouvre(o); break; }
        case SORT: e.pc[p] = i + 1; e.lu[p] = t + LECTURE.radio; e.dispo[RADIO]++; servir(RADIO); break;
        default: return;
      }
    }
  };
  const part = (s, o) => { e.libre[s] = 0; e.par[o] = s; e.st[o] = 2; quand(Math.max(oPret[o], t + D(e.ou[s], oA[o]) / (oVite[o] ? RUN : V[oRole[o]]) + oQueue[o]), o); };
  const envoie = (s, o) => { const r = oRole[o], l = e.ol[r]; for (let i = 0, n = e.on[r]; i < n; i++) if (l[i] === o) { l[i] = l[n - 1]; e.on[r]--; break; } part(s, o); };
  // Faire demi-tour : l'arrivée prévue n'aura pas lieu, la tâche est de nouveau à prendre.
  const rend_ = (o) => { const { hk, x } = e, r = oRole[o]; for (let i = 0; i < x.hn; i++) if (hk[i] === o) hk[i] = RIEN; e.libre[e.par[o]] = 1; e.st[o] = 1; e.par[o] = -1; e.arr[o] = 0; e.ol[r][e.on[r]++] = o; };
  const debute = (o) => { const p = oP[o]; e.st[o] = 3; if (p >= 0) { e.opn[p]--; e.act[p]++; maj(p); if (oVu[o] && !e.vu[p]) { e.vu[p] = 1; if (t > limite[p]) cout += k.pen + t - limite[p]; } } if (oBut[o] < t) cout += k.pen; if (oDeb[o]) { const r = oDeb[o] - 1; e.dispo[r]++; servir(r); } quand(t + (tir ? oDur[o] * ALEA[(tir * 977 + o * 31) & 4095] : oDur[o]), 1024 + o); };
  const libere = (s) => { const o = e.suite[s]; if (o >= 0) { e.suite[s] = oCle[o]; part(s, o); } else e.libre[s] = 1; };
  const evenement = (ev) => {
    if (ev === RIEN) return; if (ev < 1024) { if (oTri[ev] && e.st[ev] < 3) { let w = 0; for (let i = 1; i < nPostes; i++) if (poste[i] < poste[w]) w = i; if (poste[w] > t + 1e-6) { quand(poste[w], ev); return; } poste[w] = t + oDur[ev] + APPEL; } e.arr[ev] = 1; const m = oMate[ev]; if (m >= 0 && e.st[m] < 3) { if (!e.arr[m]) return; debute(m); } if (e.st[ev] < 3) debute(ev); }
    else if (ev < 2048) { const o = ev - 1024, p = oP[o], s = e.par[o]; e.st[o] = 4; if (s >= 0) { e.ou[s] = oB[o]; libere(s); } if (oFin[o]) { const r = oFin[o] - 1; e.dispo[r]++; servir(r); } if (p >= 0) { e.act[p]--; if (oLab[o]) e.lab[p] = t + oLab[o]; if (oLu[o]) e.lu[p] = t + oLu[o]; maj(p); if (--e.pend[p] === 0) avance(p); } }
    else if (ev < 3072) { const p = ev - 2048; if (e.act[p] > 0 && e.pend[p] === 0) { e.act[p] = 0; maj(p); } avance(p); }
    else if (ev < 3584) libere(ev - 3072); else { const r = ev - 3584; e.dispo[r]++; servir(r); }
  };
  const bref = k.spt >= 2; const repartir = (r) => {
    const l = e.ol[r]; for (;;) {
      const n = e.on[r]; if (!n) return; let bv = 0, bo = -1, bs = -1, pese = false; for (let s = 0; s < ns; s++) if (sRole[s] === r && e.libre[s]) { const u = e.ou[s]; if (!pese) { pese = true; for (let i = 0; i < n; i++) { const o = l[i], m = oMate[o]; pW[i] = 0; let w = oW[o]; const p = oP[o]; if (p >= 0 && e.act[p] > 0) w *= k.deja; if (m >= 0) { if (e.arr[m]) w *= k.mate; else if (e.st[m] === 1 && !oVite[o]) { let ok = false; for (let z = 0; z < ns; z++) if (sRole[z] === oRole[m] && e.libre[z]) { ok = true; break; } if (!ok) continue; } } if (oBx[o]) w += k.box * e.x.fb * oBx[o]; if (oP[o] < 0 && oFin[o]) w *= .5 + (oFin[o] - 1 === LIT ? e.x.fl : e.x.fb); pW[i] = w * (1 + k.age * (t - e.oT[o])); } }
        // Le poids d'une tâche ne dépend pas de qui la prend : pesée une fois. x² ne dépasse pas x puissance spt (au moins 2, x au moins 1) : qui perd déjà avec lui s'épargne la puissance.
        for (let i = 0; i < n; i++) { const w = pW[i]; if (!w) continue; const o = l[i], d = L[u * NL + oA[o]], dt = (d < 0 ? D(u, oA[o]) : d) / (oVite[o] ? RUN : V[r]), x = k.c0 + (oPret[o] - t > dt ? oPret[o] - t : dt) + k.dur * oDur[o]; if (bref && x >= 1 && w < bv * x * x * .999999) continue; const v = w / x ** k.spt; if (v > bv) { bv = v; bo = o; bs = s; } } }
      if (bo < 0) return; envoie(bs, bo);
    }
  };
  /** Déroule la suite. o, s : l'envoi imposé ; tait : ce métier passe son tour, jusqu'au prochain événement ; quitte : la tâche que s abandonne en chemin ; s2, o2 : l'autre moitié d'un échange. */
  const derouler = (s, o, tait, quitte = -1, s2 = -1, o2 = -1) => { let v = 0; for (tir = 0; tir < k.tirages; tir++) v += une(s, o, tait, quitte, s2, o2); tir = 0; return v / k.tirages; };
  const une = (s, o, tait, quitte, s2, o2) => {
    copier(np, no, ns); e = b; t = 0; cout = 0; df = 1; for (let i = 0; i < nPostes; i++) poste[i] = poste0[i]; if (quitte >= 0) rend_(quitte); if (o2 >= 0) { rend_(o2); envoie(s2, o2); } if (o >= 0) envoie(s, o); for (let r = 0; r < 4; r++) if (r !== tait) repartir(r); const { ht, x } = e;
    while (x.hn && ht[0] < HZ) { const u = ht[0]; const f = Math.exp(-u / k.tau); cout += x.rate * k.tau * (df - f); df = f; t = u; do evenement(tire()); while (x.hn && ht[0] <= t + 1e-6); for (let r = 0; r < 4; r++) if (e.on[r]) repartir(r); }
    cout += x.rate * k.tau * (df - Math.exp(-HZ / k.tau)); for (let p = 0; p < np; p++) if (!e.vu[p] && limite[p] < HZ) cout += k.pen + HZ - Math.max(0, limite[p]); e = a; t = 0; return cout;
  };

  /* ---------- La photographie ---------- */
  const tache = (role, p, dur, la, lb, o = {}) => { const i = no++; oRole[i] = ROLE[role]; oP[i] = p; oDur[i] = dur; oA[i] = la; oB[i] = lb; oMate[i] = o.mate ?? -1; oVu[i] = o.vu ? 1 : 0; oQueue[i] = o.queue || 0; oBx[i] = o.bx || 0; oLab[i] = o.lab || 0; oLu[i] = o.lu || 0; oDeb[i] = o.deb || 0; oFin[i] = o.fin || 0; oBut[i] = o.but ?? 1e9; oPret[i] = o.pret || 0; oCle[i] = -1; oVite[i] = o.vite ? 1 : 0; oTri[i] = o.kind === "tri" ? 1 : 0; oW[i] = o.w ?? POIDS[gravite[p]] * poidsDe(o.kind, k, gravite[p], o.avis); a.st[i] = 0; a.oT[i] = 0; a.arr[i] = 0; a.par[i] = -1; return i; };
  const dit = (...l) => { for (const v of l) prog[ip++] = v; }, kindOf = (q) => H.places.find((z) => z.kind === q), salles = {}, salle = (s, de) => { let m = null, md = 1e9; for (const z of (salles[s] ??= H.of(s))) { if (salles[s].length < 2) return z; if (z.who || S.enPanne(z.mod.id)) continue; const d = D(de, lieu(z.side)); if (d < md) { md = d; m = z; } } return m || salles[s][0]; };
  a.on.fill(0); a.dispo.fill(0); a.x.hn = 0; a.x.rate = a.x.fb = a.x.fl = 0; const boxe = kindOf("box") || H.places[0], litDe = (w) => H.places.find((z) => z.ward === w) || kindOf("lit");
  for (const q of H.places) { const ferme = S.enPanne(q.mod.id); if ((ferme && SALLE[q.kind] == null) || q.who || q.dirty || (!q.fixed && !q.cartOf && (q.kind === "box" || q.kind === "sauv"))) continue; const r = q.kind === "box" ? BOX : q.kind === "sauv" ? SAUV : q.kind === "lit" ? (q.ward === "rea" ? REA : q.ward === "mater" || q.ward === "pedia" || q.ward === "psy" || S.plein ? -1 : LIT) : SALLE[q.kind] ?? -1; if (r < 0) continue; if (SALLE[q.kind] != null && ferme) quand(Math.max(4, 20 - (NOW - (S.depuis[q.mod.id] ?? NOW))), 3584 + r); else a.dispo[r]++; }
  if (S.plein) { const f = Math.max(4, 22 - (NOW - S.depuis.lits)); quand(f, 3584 + LIT); quand(f, 3584 + LIT); }
  // Celui qui marche de la rue vers l'accueil : on le voit venir, il n'a pas encore de tâche.
  const vient = (p) => !p.known && !p.on_ && !p.end && !p.gone_ && p.mv;
  const ops = new Map(), qui = new Map();
  for (const p of S.pts) {
    if (p.gone || (!p.open && !(p.on_ && !p.old) && !vient(p)) || np === NP) continue; const g = gravDe(p) || 1, i = np++; qui.set(p, i); gravite[i] = g; poids[i] = 1 + k.grav * (POIDS[g] - 1); a.pend[i] = 0; a.opn[i] = p.open; a.act[i] = p.act; a.need[i] = -1; a.qT[i] = 0; a.cur[i] = 0; a.lab[i] = p.lab && !p.lab.on ? Math.max(1, p.labT + 13 - NOW) : -1; a.lu[i] = p.luT ? Math.max(0, p.luT - NOW) : -1; a.box[i] = p.place?.kind === "sauv" ? SAUV : BOX;
    a.vu[i] = p.seen || p.old || !LIMITE[g] ? 1 : 0; limite[i] = a.vu[i] ? 1e9 : (p.gT ?? (p.on_ ? p.c0 : NOW + 3)) + LIMITE[g] - NOW; if (!a.vu[i] && limite[i] < 0) limite[i] = p.late ? 1e9 : 1;
  }
  const but = (T) => (T.colere ? T.t0 + 10 - NOW : T.kind === "arret" ? T.t0 + 6 - NOW : 1e9);
  for (const T of S.open) {
    const p = T.p ? qui.get(T.p) : -1; if (p === undefined || no > NO - 300) continue; const q = T.place, la = lieu(S.target(T)), lb = T.role === "br" ? lieu(T.dest.side || T.dest.pat) : la, enB = T.p && q && (q.kind === "box" || q.kind === "sauv"), cl = T.kind === "clean", o = tache(T.role, p, T.est, la, lb, { kind: T.kind, vite: T.hurry, vu: T.sees, bx: enB ? 1 / reste(T.p, T) : 0, but: but(T), lab: T.kind === "bilan" ? 13 : 0, queue: T.pool ? 3 : 0, pret: pret(S, T), fin: cl ? 1 + (q.kind === "sauv" ? SAUV : q.kind === "box" ? BOX : q.ward ? (q.ward === "rea" ? REA : LIT) : LIT) : 0, avis: T.p?.old, w: cl ? (q.ward ? k.lits : k.clean) : T.kind === "spill" ? k.spill : T.p ? POIDS[gravDe(T.p)] * poidsDe(T.kind, k, gravDe(T.p), T.p.old) * presse(T.p, T, NOW, k) : undefined });
    if (T.kind === "back" && T.place.mod && SALLE[T.place.kind] != null) { oDeb[o] = 1 + SALLE[T.place.kind]; oLu[o] = LECTURE[T.place.kind]; } if (T.kind === "bilan" && !(T.p.vu ? T.p.info.bio : probable(T.p).bio)) oLab[o] = 0;
    ops.set(T, o); a.oT[o] = T.t0 - NOW; if (p >= 0) a.pend[p]++;
  }
  for (const T of S.open) if (T.mate && ops.has(T.mate) && ops.has(T)) oMate[ops.get(T)] = ops.get(T.mate);
  // Le parcours probable de chacun, à partir de là où il en est.
  function probable(p) { const m = p.known && MOTIFS[p.info.motif], g = gravDe(p) || 1, x = [0, .6, 1.12, 1.3, 1.5][g]; return m ? { bio: m[5] * x > .5, radio: m[7] > .5, scan: m[8] * x > .5, avis: m[9] * x > .5, hosp: g > 3 || m[10] * [0, .72, 1.36, 1.06, 2.4][g] > .5 } : { bio: g > 1, radio: false, scan: false, hosp: g > 3 }; }
  for (const [p, i] of qui) {
    const q = p.place, M = probable(p), known = p.vu, inf = p.info, B = q && (q.kind === "box" || q.kind === "sauv") ? q : boxe, bd = lieu(B.doc), bi = lieu(B.ide), bp = lieu(B.pat), bs = lieu(B.side), l = S.open.filter((T) => T.p === p), a_ = (kind) => l.some((T) => T.kind === kind), file = S.needs.find((n) => n.p === p), nd = file && file.kind; a.pc[i] = ip;
    const examine = () => { if (gravDe(p) === 4) { const x = tache("doc", i, 13, bd, bd, { kind: "rea", vite: 1, vu: 1 }), y = tache("ide", i, 13, bi, bi, { kind: "rea", vite: 1, vu: 1, lab: M.bio ? 11 : 0, mate: x }); oMate[x] = y; dit(DEUX, x, y); } else dit(DEUX, tache("ide", i, 6 * lent, bi, bi, { kind: "bilan", lab: M.bio ? 13 : 0, bx: .22 }), tache("doc", i, [7, 7, 10, 13][Math.min(3, gravDe(p))] * lent, bd, bd, { kind: "exam", vu: 1, bx: .22 })); };
    const image = (s, deja) => { const z = salle(s, bs); if (!z) return; if (p.known && aPied(p, s)) { const m = Math.round(100 * D(bp, lieu(z.pat)) / S.V.pt); if (deja < 1) dit(PLACE, RADIO); if (deja < 2) dit(PAUSE, m); if (deja < 3) dit(PAUSE, POSE[s] * 100); dit(SORT, PAUSE, m); return; } const u = lieu(z.side), d = D(bs, u) / CART + 1, r = SALLE[s]; if (deja < 1) dit(PLACE, r); if (deja < 2) dit(FAIRE, tache("br", i, d, bp, u, { kind: "move", bx: .28 })); if (deja < 3) dit(PAUSE, POSE[s] * 100); dit(FAIRE, tache("br", i, d, u, bs, { kind: "back", deb: 1 + r, lu: LECTURE[s], bx: .28 })); };
    const images = (l) => { for (const s of l) image(s, 0); }, conclure = () => { if (known && !p.su && inf.scan && gravDe(p) < 3 && sansScan(H)) dit(PAUSE, AVISM * 100); dit(LIRE); if (known ? inf.bio || inf.radio || inf.scan : M.bio || M.radio || M.scan) dit(FAIRE, tache("doc", i, 4 * lent, bd, bd, { kind: "syn", bx: .45 })); if (M.avis) dit(PAUSE, AVISM * 100); };
    const rend = () => dit(REND, tache("ash", -1, 2.5, lieu(B.foot || B.pat), bp, { w: k.clean, fin: 1 })), monter = (deja) => { const w = p.su && inf.ward !== "rea" ? inf.ward : p.known && inf.age < 15 ? "pedia" : "med", z = litDe(w); if (!z) return; const u = lieu(z.side || z.pat); if (deja < 1 && !((w === "psy" || w === "pedia" || w === "mater") && H.places.some((q) => q.ward === w && !q.who && !q.dirty))) dit(PLACE, LIT); if (deja < 2) dit(FAIRE, tache("br", i, D(bs, u) / CART + 3, bp, u, { kind: "move", bx: 1 })); rend(); dit(FAIRE, tache("ide", i, 4, lieu(z.ide), lieu(z.ide), { kind: "lit" })); };
    const hosp = p.su ? inf.hosp || p.grav === 4 : M.hosp, 
      // Ce qui manque ici l'envoie ailleurs : l'écran le dit une fois la suite connue ; avant, une urgence vitale sans réanimation ou un enfant sans pédiatrie le laissent deviner.
      loin = p.su ? !!ailleurs(H, p) : hosp && (gravDe(p) === 4 ? !possede(H, "lit", p.known && inf.age < 15 ? "pedia" : "rea") : p.known && inf.age < 15 && !possede(H, "lit", "pedia")) || known && inf.scan && gravDe(p) > 2 && sansScan(H),
      issue = () => { if (loin) { dit(PAUSE, DEPART * 100); rend(); } else if (hosp) { if (gravDe(p) < 4 && !p.traite) dit(FAIRE, tache("ide", i, 4, bi, bi, { kind: "soin", bx: .5 })); monter(0); } else { const c = p.known ? CARE[inf.motif][0] : 5; const qui_ = p.known ? soignant(inf.motif) : "ide", l_ = qui_ === "doc" ? bd : bi; if (c > 3) dit(FAIRE, tache(qui_, i, p.known ? Math.min(13, c * .75) : 5, l_, l_, { kind: "soin", bx: 1 })); dit(PAUSE, 120); rend(); } }, prevues = () => (known ? p.reste || [] : [M.radio && "radio", M.scan && "scan"].filter(Boolean)), suite = () => { images(prevues()); conclure(); issue(); };
    let direct = false; const hall = p.mv ? p.mv.to : p.at, versBox = () => Math.round(100 * Math.min(8, .3 + D(lieu(hall), bp) / S.V.pt));
    if (p.old || p.belly || p.baby != null || q?.kind === "consult") { if (a_("lit") && p.belly) { dit(PAUSE, 1400); const z = q || B, x = tache("doc", i, 12, lieu(z.doc), lieu(z.doc), { kind: "nais", vite: 1, vu: 1 }), y = tache("ide", i, 12, lieu(z.ide), lieu(z.ide), { kind: "nais", vite: 1, vu: 1, mate: x }); oMate[x] = y; dit(DEUX, x, y); } }
    else if (q?.kind === "dialyse" || q?.kind === "onco") { }
    else if (a_("tri")) { dit(PLACE, BOX, PAUSE, versBox()); examine(); suite(); }
    else if (nd === "box") { if (l.every((T) => T.kind !== "rea")) { dit(PAUSE, versBox()); if (!p.stable) examine(); } suite(); }
    else if (p.pied === 1 || p.pied === 3) { if (p.pied === 1) image("radio", 2); images((p.reste || []).slice(1)); conclure(); issue(); quand(Math.max(.1, (p.mv?.t1 ?? NOW) - NOW), 2048 + i); direct = true; }
    else if (p.trT != null) { rend(); quand(Math.max(.5, p.trT + DEPART - NOW), 2048 + i); direct = true; }
    else if (p.telT != null) { conclure(); issue(); quand(Math.max(.5, p.telT + AVISM - NOW), 2048 + i); direct = true; }
    else if (p.avisT != null && !p.su) { issue(); quand(Math.max(.5, p.avisT + AVISM - NOW), 2048 + i); direct = true; }
    else if (a_("bilan") || a_("exam") || a_("rea")) suite();
    else if (nd && SALLE[nd] != null) { image(nd, 1); images((p.reste || []).slice(1)); conclure(); issue(); }
    else if (a_("move") && l.find((T) => T.kind === "move").img) { image(p.reste?.[0] || "scan", 2); images((p.reste || []).slice(1)); conclure(); issue(); }
    else if (p.scanM && p.act) { a.act[i] = 1; quand(Math.max(.1, p.scanT + p.scanM - NOW), 2048 + i); image(p.reste?.[0] || "scan", 3); images((p.reste || []).slice(1)); conclure(); issue(); direct = true; }
    else if (a_("back")) { images((p.reste || []).slice(1)); conclure(); issue(); }
    else if (a_("syn")) { if (M.avis) dit(PAUSE, AVISM * 100); issue(); }
    else if (a_("soin")) { if (hosp) monter(0); else { dit(PAUSE, 120); rend(); } }
    else if (nd === "lit") monter(1);
    else if (a_("move")) { const T = l.find((T) => T.kind === "move"); if (T.dest.kind === "lit") monter(2); else if (B === q) rend(); }
    else if (!l.length && B === q && !p.su && p.on_) { if (!p.vu && !p.acts && !p.seen) { examine(); suite(); } else suite(); if (!p.acts) { quand(p.moving && (p.cart?.mv || p.mv) ? Math.max(.1, (p.cart?.mv || p.mv).t1 - NOW) + .5 : p.moving ? 1 : .05, 2048 + i); direct = true; } }
    else if (vient(p)) { dit(FAIRE, tache("ide", i, 4 * lent, lieu(H.of("tri")[0].ide), lieu(H.of("tri")[0].ide), { kind: "tri" }), PLACE, BOX, PAUSE, versBox()); examine(); suite(); quand(Math.max(.1, p.mv.t1 - NOW) + 1, 2048 + i); direct = true; }
    else if (!l.length && !q && !nd && p.on_) { if (!p.known) dit(FAIRE, tache("ide", i, 4 * lent, lieu(H.of("tri")[0].ide), lieu(H.of("tri")[0].ide), { kind: "tri" })); dit(PLACE, BOX, PAUSE, versBox()); examine(); suite(); quand(p.known ? .6 : 1, 2048 + i); direct = true; }
    dit(FIN); if (nd) { const r = nd === "box" ? BOX : nd === "lit" ? (p.su && inf.ward === "rea" ? REA : LIT) : SALLE[nd] ?? 7; a.need[i] = r; a.qT[i] = file.t - NOW; if (r === BOX) a.x.fb += POIDS[gravite[i]]; else if (r === LIT) a.x.fl += POIDS[gravite[i]]; } if (!direct && !p.scanM) a.act[i] = Math.min(p.act, l.filter((T) => T.state === "doing").length + (p.act && !l.length ? 1 : 0)); maj(i);
  }
  { let w = 0; nPostes = Math.min(8, H.of("tri").length); poste0.fill(0); for (const T of S.open) if (T.kind === "tri" && T.state === "doing" && w < nPostes) poste0[w++] = Math.max(.3, T.t1 + T.est - NOW) + APPEL; }
  // L'équipe : qui est libre, qui le sera, et ce que chacun a déjà en main.
  for (const s of S.staff) {
    const i = ns++; s.i_ = i; sRole[i] = ROLE[s.role]; a.libre[i] = 0; a.suite[i] = -1; const loc = S.pos(s); a.ou[i] = lieu(loc); if (s.off || s.part) continue; if (S.freeOf(s)) { a.libre[i] = 1; continue; }
    let av = -1; for (let j = s.queue.length - 1; j >= 0; j--) { const o = ops.get(s.queue[j]); if (o === undefined) continue; a.st[o] = 2; a.par[o] = i; oCle[o] = av; av = o; } a.suite[i] = av; const T = s.cur, o = T && ops.get(T); if (!T) { a.libre[i] = 1; continue; }
    if (o === undefined) { a.ou[i] = lieu(s.pushing?.mv?.to || loc); quand(Math.max(.3, (s.pushing?.mv?.t1 ?? NOW + 1) - NOW), 3072 + i); continue; }
    a.par[o] = i; if (T.state === "doing") { a.st[o] = 3; a.arr[o] = 1; quand(Math.max(.3, T.t1 + T.est - NOW), 1024 + o); } else { a.st[o] = 2; if (T.state === "wait" && !oPret[o]) a.arr[o] = 1; else if (T.state === "wait") quand(oPret[o], o); else quand(T.state === "called" ? Math.max(.3, oPret[o]) : D(a.ou[i], oA[o]) / (T.hurry ? RUN : V[sRole[i]]) + oQueue[o], o); }
  }
  for (const [T, o] of ops) if (a.st[o] === 0) { a.st[o] = 1; const r = oRole[o]; if (T.by) a.st[o] = 2; else a.ol[r][a.on[r]++] = o; }
  nl0 = nl + 1;
  return {
    /** Le meilleur envoi parmi les premiers de la liste, ou null s'il vaut mieux attendre un instant. */
    choisir: (l, idle) => {
      const vus = new Set(), c = []; for (const x of l) { if (c.length >= k.essais) break; const o = ops.get(x.q); if (o === undefined) return l[0]; const id = o; if ((vus.has(id) && c.filter((z) => z.q === x.q).length > 1)) continue; vus.add(id); c.push(x); }
      const r = ROLE[c[0].q.role]; let m = null, mc = 1e18; for (const [j, x] of c.entries()) { const v = derouler(x.s.i_, ops.get(x.q), -1) + (j ? k.marge : 0); if (v < mc) { mc = v; m = x; } }
      if (k.tient && !c[0].q.hurry) { const v = derouler(-1, -1, r) + k.marge * 2; if (v < mc) return null; } return m;
    },
    /** Celui-ci est en chemin : vaut-il mieux le détourner vers une autre tâche ? l : [{ s, q, z }], z s'il laisse sa tâche à un autre. */
    detour: (l) => { let m = null, mc = derouler(-1, -1, -1) - k.vire; for (const x of l) { const o = ops.get(x.q), c = ops.get(x.s.cur); if (o === undefined || c === undefined) continue; const v = x.q2 ? derouler(x.z.i_, o, -1, c, x.s.i_, ops.get(x.q2)) : derouler((x.z || x.s).i_, o, -1, c); if (v < mc) { mc = v; m = x; } } return m; },
    /** L'envoi est fait : la suite en tient compte. */
    envoye: (x) => { envoie(x.s.i_, ops.get(x.q)); },
  };
};
