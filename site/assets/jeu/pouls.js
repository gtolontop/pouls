// Celui qui décide : à chaque fois que quelque chose change, qui envoyer où ? Pouls, et la règle à laquelle on le compare.
// Pouls ne connaît que ce que l'écran montre : les tâches ouvertes, où est chacun, ce qu'il lui reste à faire. Jamais l'avenir.
import { POIDS } from "./moteur.js";

// Réglé par art/jeu.mjs sur des centaines de gardes, puis vérifié sur d'autres.
export const K = { age: 0.021, dur: 0.114, c0: 1.181, back: 4.572, clean: 4.836, syn: 1.101, exam: 0.228, tri: 0.323, bed: 0.717, bell: 12.312, spill: 0.117, ship: 0.312, mate: 5.79, hold: 0.911, box: 1.044, soin: 4.638, bilan: 0.464, tot: 2.922, spt: 0.731, rea: 7.387 };
const kindK = { back: "back", syn: "syn", exam: "exam", tri: "tri", lit: "bed", bell: "bell", unplug: "bell", plug: "bell", move: "ship", soin: "soin", bilan: "bilan", rea: "rea", arret: "rea", nais: "rea" };
// Ce qu'il reste à faire à un patient avant que son box se libère : finir ceux qui sont près de la sortie vide la salle d'attente.
const reste = (p, T) => { const i = p.info; if (T.kind === "soin" || T.final) return 1; if (T.kind === "syn") return i.hosp ? 2.5 : 2; return 3 + (i.bio ? 1 : 0) + (i.radio ? 1.5 : 0) + (i.scan ? 1.5 : 0) + (i.hosp ? 1 : 0); };

export const valeur = (S, T, k = K) => {
  const wait = S.now - T.t0; let w;
  if (T.kind === "clean") { const q = S.needs.filter((n) => (n.kind === "box" && (T.place.kind === "box" || T.place.kind === "sauv")) || (n.kind === "lit" && T.place.ward)); w = k.clean * (.5 + q.reduce((a, n) => a + POIDS[n.p.grav], 0)); }
  else if (T.kind === "spill") w = k.spill;
  else w = POIDS[T.p.grav] * (k[kindK[T.kind]] || 1);
  if (T.kind === "back" && S.open.some((o) => o !== T && o.dest === T.place)) w *= 1.6;
  if (T.kind === "exam" && T.p.grav === 3) w *= 1.5;
  if (T.mate && T.mate.state === "wait") w *= k.mate;
  if (T.p && T.place && (T.place.kind === "box" || T.place.kind === "sauv")) { const f = S.needs.reduce((a, n) => a + (n.kind === "box" ? POIDS[n.p.grav] : 0), 0); w += k.box * f / reste(T.p, T); }
  return w * (1 + k.age * wait);
};
/** Pouls : chaque tâche va à celui qui y sera le plus tôt, même s'il finit d'abord autre chose ; les plus utiles d'abord. */
export const pouls = (roles = null, k = K) => (S) => {
  // Une urgence vitale détourne celui qui n'a pas encore commencé autre chose, ou fait laisser un soin qui peut attendre.
  for (const q of S.open) if (q.hurry && q.state === "open" && !q.by && (!roles || roles.includes(q.role))) {
    let b = null; for (const s of S.staff) if (s.role === q.role && !s.pushing && (S.freeOf(s) || S.coupable(s) || (s.cur && s.cur.state === "go" && !s.cur.hurry))) { const x = S.coupable(s), c = S.travel(S.pos(s), q) + (x ? 1.5 + .4 * (S.now - s.cur.t1) : 0); if (!b || c < b.c) b = { s, c, x }; }
    if (!b) continue; if (b.s.cur && !b.x) S.drop(b.s.cur); S.assign(q, b.s, { by: "pouls", front: true, coupe: b.x });
  }
  for (const role of ["doc", "ide", "br", "ash"]) {
    if (roles && !roles.includes(role)) continue; const team = S.staff.filter((s) => s.role === role), idle = team.filter(S.freeOf); if (!idle.length) continue;
    let T = S.open.filter((q) => q.role === role && q.state === "open" && !q.by); if (!T.length) continue;
    const av = new Map(team.map((s) => [s, S.freeOf(s) ? { t: 0, loc: s.at } : S.avail(s)])), cost = (s, q) => av.get(s).t + S.travel(av.get(s).loc, q), left = new Set(team);
    // Un geste à deux ne part que si l'autre peut venir.
    T = T.filter((q) => { const o = q.mate; if (!o || q.hurry || (roles && !roles.includes(o.role))) return true; if (o.state === "wait") return true; const eta = (z) => { const a = S.freeOf(z) ? { t: 0, loc: z.at } : S.avail(z); return a.t + (z.cur === o || z.queue.includes(o) ? 0 : S.travel(a.loc, o)); }, l = o.by ? [o.by] : S.staff.filter((z) => z.role === o.role); return Math.min(...l.map(eta)) < Math.min(...idle.map((z) => S.travel(z.at, q))) + k.tot; });
    while (T.length && [...left].some((s) => idle.includes(s))) {
      let best = null; for (const q of T) for (const s of left) { const c = cost(s, q), v = valeur(S, q, k) / (k.c0 + c + k.dur * q.est) ** k.spt; if (!best || v > best.v) best = { v, q, s, c }; }
      const { q, s } = best; T = T.filter((z) => z !== q); left.delete(s);
      if (!idle.includes(s)) { // le meilleur est encore occupé : on l'attend s'il y sera vraiment plus tôt
        let alt = null; for (const z of left) if (idle.includes(z)) { const c = cost(z, q); if (!alt || c < alt.c) alt = { z, c }; } if (!alt || best.c < alt.c * k.hold) continue; left.add(s); left.delete(alt.z); S.assign(q, alt.z, { by: "pouls" }); continue;
      }
      S.assign(q, s, { by: "pouls" });
    }
  }
};
/** Premier arrivé, premier servi : la tâche la plus ancienne, au soignant libre le plus proche. Les urgences vitales passent devant. */
export const file = (S) => { for (;;) { let best = null; for (const T of S.open) if (T.state === "open" && !T.by) { const f = S.staff.filter((s) => s.role === T.role && S.freeOf(s)); if (!f.length) continue; const a = (T.p?.grav === 4 ? -1e4 : 0) + T.t0; if (!best || a < best.a) best = { a, T, f }; } if (!best) return; best.f.sort((a, b) => S.travel(a.at, best.T) - S.travel(b.at, best.T)); S.assign(best.T, best.f[0], { by: "file" }); } };
