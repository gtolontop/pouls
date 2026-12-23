// Celui qui décide : à chaque fois que quelque chose change, qui envoyer où ? Pouls, et la règle à laquelle on le compare.
//
// Pouls ne connaît que ce que l'écran montre : les tâches ouvertes, où est chacun, ce que l'on sait de chaque patient. Jamais
// l'avenir : ni les arrivées, ni les pannes, ni la durée exacte d'un geste. art/triche.mjs le vérifie.
//
// Il décide en trois temps.
//   1. Une valeur par tâche (valeur) : la gravité, l'attente, ce que la tâche débloque, rapportées au temps qu'elle prend.
//   2. Pour chaque envoi possible parmi les meilleurs, et pour « attendre un peu », il déroule la suite probable dans un modèle
//      réduit de l'hôpital (prevoir.js), avec des durées moyennes, et compte l'attente et les retards que cela donne.
//   3. Il garde le meilleur envoi, puis recommence pour le soignant libre suivant, en tenant compte du précédent. Il peut aussi
//      détourner quelqu'un en chemin, ou échanger deux trajets ; et n'envoie personne attendre un collègue, une ambulance ou un poste de tri occupé.
// S.raconte, si quelqu'un l'a posé, reçoit chaque décision avec ce qui l'a faite (pourquoi.js en tire une phrase) ; il ne renvoie rien.
import { POIDS, LIMITE, gravVue } from "./moteur.js";
import { prevoir } from "./prevoir.js";

// Réglé par art/reglage.mjs sur des gardes que art/jeu.mjs ne regarde pas.
export const K = { age: 0.0145, dur: 0.201, c0: 0.877, back: 1.36, clean: 24.3, syn: 1.1, exam: 0.221, tri: 0.203, bed: 0.264, bell: 1, spill: 0.083, ship: 0.385, mate: 6.84, box: 0.4, soin: 8.58, bilan: 0.25, spt: 2.6, rea: 5, tot: 2, hz: 20, tau: 13, deja: 0.951, plug: 1.05, unplug: 1.22, consult: 1.52, kine: 0.956, avis: 0.953, lits: 3.92, presse: 0.404, grave: 1.08, grav: 0.15, pen: 60, essais: 5, marge: 0.243, tient: 1, tirages: 5, vire: 0.15, vmax: 5, dn: 20, seuil: 0.2, relais: 0.478, troc: 0.5, duo: 0.8, poste: 1 };
const kindK = { back: "back", syn: "syn", exam: "exam", tri: "tri", lit: "bed", bell: "bell", unplug: "unplug", plug: "plug", consult: "consult", kine: "kine", move: "ship", soin: "soin", bilan: "bilan", rea: "rea", arret: "rea", nais: "rea" };
/** Le poids d'un geste, à gravité égale : ce qu'il débloque. avis : dans les étages. */
export const poidsDe = (kind, k, g = 1, avis = false) => (avis && kind === "exam" ? k.avis : k[kindK[kind]] || 1) * (kind === "exam" && g === 3 ? k.grave : 1);
/** Plus l'on approche du délai où son état s'aggrave, plus il presse de le voir. */
export const presse = (p, T, now, k) => { const l = !p.seen && !p.old && LIMITE[gravDe(p)] && p.c0 != null ? (now - (p.gT ?? p.c0)) / LIMITE[gravDe(p)] : 0; return 1 + k.presse * Math.min(1.5, Math.max(0, l)); };
/** La gravité que l'on connaît (gravVue, dans moteur.js). Avant le tri, Pouls suppose un cas courant. */
export const gravDe = (p) => gravVue(p) || 2;
const enBox = (q) => q && (q.kind === "box" || q.kind === "sauv");
/** Ce qu'il reste à faire à un patient avant que son box se libère, d'après ce que l'on sait de lui : finir ceux qui sont près de la sortie vide la salle d'attente. */
export const reste = (p, T) => { const i = p.info; if (T.kind === "soin" || T.final) return 1; if (T.kind === "syn") return 2.2; if (!p.vu) return 4.5; return 3 + (i.bio && !p.lab?.on ? 1 : 0) + 1.5 * (p.reste?.length || 0); };

export const valeur = (S, T, k = K) => {
  const wait = S.now - T.t0; let w;
  if (T.kind === "clean") { const q = S.needs.filter((n) => (n.kind === "box" && enBox(T.place)) || (n.kind === "lit" && T.place.ward)); w = (T.place.ward ? k.lits : k.clean) * (.5 + q.reduce((a, n) => a + POIDS[gravDe(n.p)], 0)); }
  else if (T.kind === "spill") w = k.spill;
  else w = POIDS[gravDe(T.p)] * poidsDe(T.kind, k, gravDe(T.p), T.p.old) * presse(T.p, T, S.now, k) * (T.p.act ? k.deja : 1);
  if (T.mate && T.mate.state === "wait") w *= k.mate;
  if (T.p && enBox(T.place)) { const f = S.needs.reduce((a, n) => a + (n.kind === "box" ? POIDS[gravDe(n.p)] : 0), 0); w += k.box * f / reste(T.p, T); }
  return w * (1 + k.age * wait);
};

/** Un poste de tri de libre d'ici d minutes ? Envoyer plus d'infirmiers que de postes, c'est les faire attendre devant la porte. */
const posteLibre = (S, d) => { const l = S.open.filter((q) => q.kind === "tri" && q.by), n = S.H.of("tri").length; return l.length < n || l.filter((q) => q.state !== "doing" || q.t1 + q.est - S.now > d).length < n; };
/** Dans combien de minutes le geste pourra commencer : au tri, il faut que le poste se libère et que le patient ait marché jusqu'à la chaise. */
export const pret = (S, T) => {
  if (T.pretT) return Math.max(0, T.pretT - S.now); if (T.kind !== "tri") return 0; const p = T.p, l = S.H.of("tri"), v = S.V.pt * .9; if (p.tq) return p.mv ? Math.max(0, p.mv.t1 - S.now) : 0;
  // Il finit d'abord d'aller s'asseoir ; puis on l'appelle, et il marche jusqu'au poste.
  const reste = p.mv ? Math.max(0, p.mv.t1 - S.now) : 0; let m = 99; for (const q of l) { const o = q.who?.triT, r = !q.who || (o && o.state === "open") ? 0 : o && o.state === "doing" ? Math.max(0, o.t1 + o.est - S.now) : 5; m = Math.min(m, Math.max(reste, r) + S.H.length(p.at, q.pat) / v + .3); } return m;
};
const ROLES = ["doc", "ide", "br", "ash"];
/** Une urgence vitale détourne celui qui n'a pas encore commencé autre chose, ou fait laisser un soin qui peut attendre. */
const vitales = (S, roles, k) => {
  const tenues = new Set();
  // Dans combien de minutes quelqu'un de ce métier peut être auprès du patient, en laissant un soin s'il le faut.
  const des = (o) => (o.state === "wait" || o.state === "doing" ? 0 : o.by ? (o.by.cur === o ? (o.by.mv ? o.by.mv.t1 - S.now : 0) : S.avail(o.by).t) : Math.min(99, ...S.staff.filter((s) => s.role === o.role && !s.off && !s.part).map((s) => { const x = S.freeOf(s) || S.coupable(s) || (s.cur && s.cur.state === "go" && !s.cur.hurry), a = x ? { t: 0, loc: S.pos(s) } : S.avail(s); return a.t + S.travel(a.loc, o); })));
  for (const q of S.open) if (q.hurry && q.state === "open" && !q.by && (!roles || roles.includes(q.role))) {
    let b = null; for (const s of S.staff) if (s.role === q.role && !s.pushing && !s.off && !s.part && (S.freeOf(s) || S.coupable(s) || (s.cur && s.cur.state === "go" && !s.cur.hurry))) { const x = S.coupable(s), c = S.travel(S.pos(s), q) + (x ? 1.5 + .4 * (S.now - s.cur.t1) : 0); if (!b || c < b.c) b = { s, c, x }; }
    if (!b) continue;
    // L'ambulance roule encore, ou il faut être deux et l'autre est retenu : inutile d'attendre les bras croisés, on part pour arriver en même temps.
    if ((q.pretT ?? 0) - S.now - b.c > k.duo || q.mate && (!roles || roles.includes(q.mate.role)) && des(q.mate) - b.c > k.duo) { tenues.add(q); S.poke(); continue; }
    S.raconte?.({ quand: "vitale", T: q, s: b.s, coupe: b.x }); if (b.s.cur && !b.x) S.drop(b.s.cur, { by: "pouls" }); S.assign(q, b.s, { by: "pouls", front: true, coupe: b.x });
  }
  return tenues;
};
// Quelqu'un marche vers une tâche, et une autre vient de s'ouvrir, plus pressée ou à deux pas de lui : on peut le détourner, laisser sa tâche à un collègue plus près, ou échanger les leurs.
const enRoute = (S, s, k, roles) => { const c = s.cur; return !!c && c.state === "go" && !c.hurry && !c.pool && (c.vire || 0) < k.vmax && !s.pushing && !s.queue.length && !!s.mv && s.mv.t1 - S.now >= .5 && (!roles || roles.includes(s.role)) && (c.kind !== "clean" || !!c.place.cartOf); };
const detours = (S, k, roles) => {
  const l = [], r = S.staff.filter((s) => enRoute(S, s, k, roles)); if (!r.length) return; const note = (T, d) => valeur(S, T, k) / (k.c0 + d + k.dur * T.est) ** k.spt;
  for (const s of r) { const c = s.cur, v = note(c, s.mv.t1 - S.now), ici = S.pos(s); for (const q of S.open) if (q.role === s.role && q.state === "open" && !q.by && !q.mate) { const u = note(q, Math.max(S.travel(ici, q), q.kind === "tri" ? pret(S, q) : 0)); if (u > v * k.seuil && (q.kind !== "tri" || posteLibre(S, k.poste))) l.push({ s, q, u: u / v }); } }
  for (const s of r) if (s.mv.t1 - S.now >= 1) for (const z of S.staff) if (z.role === s.role && S.freeOf(z)) { const d = S.travel(S.pos(z), s.cur); if (d < s.mv.t1 - S.now - k.relais) l.push({ s, z, q: s.cur, u: 9 }); }
  for (let i = 0; i < r.length; i++) for (let j = i + 1; j < r.length; j++) { const s = r[i], z = r[j]; if (s.role !== z.role || s.cur.mate || z.cur.mate) continue; const d = s.mv.t1 + z.mv.t1 - 2 * S.now - S.travel(S.pos(s), z.cur) - S.travel(S.pos(z), s.cur); if (d > k.troc) l.push({ s, z, q: s.cur, q2: z.cur, u: 10 + d }); }
  if (!l.length) return; l.sort((a, b) => b.u - a.u); const b = prevoir(S, k, roles).detour(l.slice(0, k.dn)); if (!b) return; const vire = (s) => { s.cur.vire = (s.cur.vire || 0) + 1; S.drop(s.cur, { by: "pouls" }); };
  if (S.raconte) { if (b.q2) { const d = { quand: "echange", a: b.s, b: b.z, gain: b.u - 10 }; S.raconte({ ...d, T: b.q, s: b.z }); S.raconte({ ...d, T: b.q2, s: b.s }); } else S.raconte({ quand: b.z ? "relais" : "detour", T: b.q, s: b.z || b.s, a: b.s }); }
  vire(b.s); if (b.q2) { vire(b.z); S.assign(b.q2, b.s, { by: "pouls" }); } S.assign(b.q, b.z || b.s, { by: "pouls" });
};
/** Pouls. roles : les métiers qu'il dirige ; null : tous. */
export const pouls = (roles = null, k = K) => (S) => {
  const tenues = vitales(S, roles, k); let M = null;
  for (const role of ROLES) {
    if (roles && !roles.includes(role)) continue; let idle = S.staff.filter((s) => s.role === role && S.freeOf(s)); if (!idle.length) continue;
    let T = S.open.filter((q) => q.role === role && q.state === "open" && !q.by && !tenues.has(q)); if (!T.length) continue;
    // Un geste à deux ne part que si l'autre peut venir bientôt.
    T = T.filter((q) => { const o = q.mate; if (!o || q.hurry || (roles && !roles.includes(o.role)) || o.state === "wait") return true; const eta = (z) => { const a = S.freeOf(z) ? { t: 0, loc: z.at } : S.avail(z); return a.t + (z.cur === o || z.queue.includes(o) ? 0 : S.travel(a.loc, o)); }, l = o.by ? [o.by] : S.staff.filter((z) => z.role === o.role); return Math.min(...l.map(eta)) < Math.min(...idle.map((z) => S.travel(S.pos(z), q))) + k.tot; });
    while (T.length && idle.length) {
      if (role === "ide" && T.some((q) => q.kind === "tri") && !posteLibre(S, k.poste)) { T = T.filter((q) => q.kind !== "tri"); S.poke(); if (!T.length) break; }
      const l = []; for (const q of T) { const v = valeur(S, q, k), a = pret(S, q); for (const s of idle) { const c = Math.max(a, S.travel(S.pos(s), q)); l.push({ s, q, c, v: v / (k.c0 + c + k.dur * q.est) ** k.spt }); } }
      l.sort((a, b) => b.v - a.v); let b = l[0];
      if (k.essais) { M ||= prevoir(S, k, roles); b = M.choisir(l, idle); if (!b) { S.poke(); break; } }
      S.raconte?.({ quand: "choix", b, l }); S.assign(b.q, b.s, { by: "pouls" }); M?.envoye(b); T = T.filter((z) => z !== b.q); idle = idle.filter((z) => z !== b.s);
    }
  }
  if (k.vire && k.essais) detours(S, k, roles);
};
/** Premier arrivé, premier servi : la tâche la plus ancienne, au soignant libre le plus proche. Les urgences vitales passent devant, dès qu'on les connaît. */
const premier = (S, sauf = []) => { let best = null; for (const T of S.open) if (T.state === "open" && !T.by && !sauf.includes(T.role)) { const f = S.staff.filter((s) => s.role === T.role && S.freeOf(s)); if (!f.length) continue; const a = (T.p && gravVue(T.p) === 4 ? -1e4 : 0) + T.t0; if (!best || a < best.a) best = { a, T, f }; } if (!best) return false; best.f.sort((a, b) => S.travel(a.at, best.T) - S.travel(b.at, best.T)); return S.assign(best.T, best.f[0], { by: "file" }); };
export const file = (S) => { while (premier(S)); };
/** La même règle, à la main : un ordre par minute de garde, le rythme de quelqu'un qui regarde, choisit et touche. C'est elle que le joueur doit battre ; seul : ce que Pouls garde à sa charge, pour elle comme pour lui. */
export const RYTHME = 1.5;
export const fileMain = (seul = []) => { const aide = seul.length ? pouls(seul) : null; let prochain = RYTHME, reveil = -1; return (S) => { aide?.(S); if (S.now + 1e-9 < prochain) { if (reveil < prochain) { reveil = prochain; S.reveil(prochain); } return; } if (premier(S, seul)) { prochain = S.now + RYTHME; reveil = prochain; S.reveil(prochain); } }; };
