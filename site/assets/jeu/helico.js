// L'hélicoptère du SAMU, dans les grands hôpitaux : l'hélistation sur le toit de l'aile technique, l'appareil, le brancard, le monte-malade.
//
// Il n'ajoute personne : il amène, à la place d'une ambulance, une urgence vitale que la garde avait déjà (evenements.js, helicoDe). Le moteur ne
// le sait pas : à la minute où le patient lui arrive, le brancard sort du monte-malade dans le sas, et tout suit ses temps habituels. Ce qui
// précède (approche, posé, déchargement, descente) et ce qui suit (remontée, décollage) sont des fonctions de la minute de garde : en accéléré,
// en pause ou dans une garde rejouée, la scène est toujours au bon endroit.
import { FL, endOf, poserDessus } from "./hopital.js";
import { hyp, manoeuvre, poseA, allure } from "./chemins.js";

const PI = Math.PI, N = -PI / 2, S_ = PI / 2, { min, max, abs, cos, sin } = Math, clamp = (v, a, b) => max(a, min(b, v)), wrap = (a) => { while (a > PI) a -= 2 * PI; while (a < -PI) a += 2 * PI; return a; };
const ss = (a, b, x) => { const u = clamp((x - a) / (b - a), 0, 1); return u * u * (3 - 2 * u); }, doux = (a, b, x) => { const u = clamp((x - a) / (b - a), 0, 1); return u * u * u * (u * (6 * u - 15) + 10); };
/** Combien de minutes avant le patient l'appareil se montre. */
export const AVANT_VOL = 13.2;
const ID = -7; // son brancard et son patient, avant que le moteur ne leur donne un numéro
const HAUT = 50, CAP = -50 * PI / 180, AX = [cos(CAP), sin(CAP)], CABINE = -13.5 /* où s'arrête le brancard, compté depuis la façade */, OM = 15;

/** K : ce que vue.js prête. */
export const createHelico = (K) => {
  const { R, rig, thing, turnBone, writeRigid, gl } = K;
  let ev = null, P = null, C = null, p0 = null, retour = null, ang = 0, trace = 0, om = 0, cab = HAUT, portes = [0, 0], manche = 0, partis = false, ici = false, G0 = 0, G1 = 0;
  const min_ = () => K.now - ev.t;
  // Le sol, là-haut : la plateforme, et le plancher de la cabine où qu'elle soit. Partout ailleurs, celui de la ville.
  const dansCab = (x, y) => abs(x - P.gx) < 7.4 && y < P.gy + 3 && y > P.gy - (cab > 45 ? 34 : 46), sol = (x, y) => (x < G0 || x > G1 ? null : dansCab(x, y) ? cab : abs(x - P.x) < 57 && abs(y - P.y) < 57 && y < P.gy - 9 ? HAUT : null);
  /** Une suite de points : le brancard est tiré jusqu'au point n, puis poussé, la tête devant. */
  const trajet = (pts, n) => manoeuvre({ route: () => ({ pts, n0: n, n1: 1, hall: [] }) }, { from: { in: pts.slice(0, n).reverse() }, to: { in: pts.slice(-1) } }, 0, n ? null : [pts[0], pts[0]]);
  let aller = null, revenir = null; const arriere = (d) => [P.x - AX[0] * d, P.y - AX[1] * d];
  const load = () => {
    P = K.ville.heliport || null; ev = (P && K.S.garde.evs.find((e) => e.k === "amb" && e.helico)) || null; C = p0 = retour = null; om = 0; ang = CAP + .4; portes = [0, 0]; partis = false; cab = ev ? HAUT : FL; if (P) { G0 = min(P.x - 57, P.gx - 7.4); G1 = max(P.x + 57, P.gx + 7.4); } poserDessus(P ? sol : null); if (!P) return;
    const fin = [P.gx, P.gy + CABINE]; aller = trajet([arriere(4), arriere(40), arriere(44), [P.gx + 3, P.gy - 48], [P.gx, P.gy - 38], fin], 2); revenir = trajet([fin, [P.gx, P.gy - 42], [P.gx + 4, P.gy - 47], arriere(43), arriere(4)], 0);
  };

  /* ---------- Le vol ----------
     u : les minutes, depuis l'arrivée du patient (négatives) ; w : depuis que l'équipe est revenue au monte-malade. Rend [x, y, h, cap, tangage, roulis], ou null. */
  const vol = () => {
    if (!ev) return null; const u = min_();
    if (retour == null) {
      if (u < -AVANT_VOL) return null; const q = 1 - clamp((u + AVANT_VOL) / 4.9, 0, 1), d = 900 * q ** 2.25 /* plus de 2 : il s'arrête sans à-coup */, tour = doux(-9, -7.2, u), h = 26 * (1 - doux(-7.7, -6.3, u)) + 170 * q ** 2.1;
      return [P.x + AX[0] * d, P.y + AX[1] * d, h, CAP + PI * (1 - tour), -.16 * ss(.02, .3, q) * (1 - ss(.6, 1, q)) + .05 * ss(.75, 1, q), .1 * sin(PI * tour) + .02 * sin(u * 3.1) * ss(0, 6, h), min(1, 3 * (1 - q) + .02)];
    }
    const w = K.now - retour - 10.6; if (w < 0) return [P.x, P.y, 0, CAP, 0, 0, 1]; const q = clamp((w - .9) / 5.4, 0, 1), d = 900 * q ** 2.05; if (q >= 1) return null;
    return [P.x + AX[0] * d, P.y + AX[1] * d, 14 * doux(0, 1.3, w) + 190 * q ** 2.05, CAP, .15 * ss(0, .18, q) * (1 - ss(.5, .9, q)), .02 * sin(w * 3) * ss(0, 1, w), 1 - ss(.86, 1, q)];
  };
  // Le régime du rotor, de 0 à 1 : il ralentit une fois posé, il se relance avant de repartir.
  const regime = () => { if (!ev) return 0; const u = min_(); if (retour == null) return u < -6 ? 1 : (1 - clamp((u + 6) / 6.4, 0, 1)) ** 1.6; return doux(5.2, 10.2, K.now - retour); };

  /* ---------- Le brancard, avant et après ---------- */
  const present = () => ev && ((retour == null && min_() >= -AVANT_VOL && min_() < 0) || (retour != null && !partis));
  const pose = (Z, k, tenir) => { const [x, y, h, b] = poseA(Z, Z.len * k), px = C.x, py = C.y; C.x = x; C.y = y; C.h = h; C.rev = !!b; const v = px == null || !K.dt ? 0 : hyp(x - px, y - py) / K.dt; C.v = v < 90 ? v : 0; C.wd += C.v * K.dt * (b ? 1 : -1); C.al = tenir; };
  const naitre = () => {
    const c = { pro: true, id: ID, at: K.H.west.amb, h: 0, rider: null, crew: "smur", mv: null, helico: true }; C = K.chariot({ h: CAP + PI, al: 0, L: 7, R: 3.4, pro: true, wd: 0, jx: 0, jy: 0, v: 0, c, helico: true, tenu: true });
    p0 = { pt: true, id: ID, info: ev.i, grav: 4, nom: ev.i.nom, wait: 0, ww: 0, act: 0, need: null, moving: true, on_: true, lie: true, sit: null, st: "amb", known: true, amb: true, cart: c, at: c.at, doing: "arrive en hélicoptère" }; c.rider = p0; K.carts.set(c.id, C); K.folk.set(p0.id, K.naitre(p0));
  };
  const oublier = () => { if (C && K.carts.get(ID) === C) K.carts.delete(ID); K.folk.delete(ID); };
  /** Avant les brancards : où en sont l'appareil, la cabine et l'équipe. */
  const pas = () => {
    if (!ev) return; const u = min_(), w = retour == null ? -1 : K.now - retour;
    if (retour == null) { cab = u < -20 ? FL : u < -1.95 ? HAUT : HAUT + (FL - HAUT) * doux(-1.75, -.5, u); if (u < -14) cab = FL + (HAUT - FL) * doux(-16, -14.4, u); } else cab = FL + (HAUT - FL) * doux(.55, 1.8, w) - (HAUT - FL) * doux(6.2, 7.6, w);
    const haut = retour == null ? ss(-3.6, -3.2, u) * (1 - ss(-2.25, -1.9, u)) : ss(1.8, 2.15, w) * (1 - ss(3.6, 4, w)), bas = retour == null ? ss(-.5, -.12, u) * (1 - (C?.c.mv && hyp(C.x - P.gx, C.y - P.gy) < 44 ? 0 : u > 1.2 ? 1 : 0)) : 1 - ss(.1, .5, w); const vient = C && !C.c.gone && C.c.mv?.to === K.H.west.amb && hyp(C.x - P.gx, C.y - P.gy) < 70;
    portes[0] += clamp(haut - portes[0], -3 * K.dt, 3 * K.dt); portes[1] += clamp((vient || (retour == null && C?.sort && !C.c.gone) ? 1 : bas) - portes[1], -1.6 * K.dt, 1.6 * K.dt);
    if (C && C.c.gone && retour == null) { retour = K.now; C.tenu = true; C.c = { pro: true, id: ID, at: K.H.west.amb, crew: "smur", mv: null, helico: true, rider: null }; C.mv = null; for (const [k, D] of K.carts) if (D === C) K.carts.delete(k); K.carts.set(ID, C); }
    if (!present()) { if (C?.tenu) { oublier(); if (retour != null) C = null; } return; } if (!C) { if (retour != null) return; naitre(); }
    if (retour == null) { const k = clamp((u + 5.2) / 3, 0, 1), dehors = ss(-5.7, -5.2, u); pose(aller, allure(k, .16), dehors); C.eq = dehors; }
    else { const k = clamp((w - 2) / 3.1, 0, 1), la = 1 - ss(5.1, 5.6, w); pose(revenir, allure(k, .16), la); C.eq = la; if (w > 5.8) { partis = true; oublier(); C = null; return; } }
    K.equipe(C, C.c); for (const a of C.crew) { a.al = C.eq; a.hide = !C.eq; a.doing = "équipe du SMUR"; } const a = retour == null && K.folk.get(ID); if (a) { K.patient(p0, a); a.al = C.al; }
  };
  /** Le patient entre dans la garde : le même brancard, la même équipe et le même corps continuent. Rend vrai si c'est lui. */
  const remise = (p, c) => {
    if (!ev || p.info !== ev.i) return false; c.helico = true; p.doing = "arrive en hélicoptère"; if (!C) return true;
    const a = K.folk.get(ID); K.carts.delete(ID); K.folk.delete(ID); C.c = c; C.tenu = false; K.carts.set(c.id, C); if (a) { a.p = p; a.key = p.id; K.folk.set(p.id, a); } return true;
  };
  /** Son chemin dans l'hôpital part du monte-malade, et y revient. Le moteur, lui, a déjà fixé les minutes. */
  // Poussé tout du long, la tête devant : le monte-malade se traverse. Entre ses vitres, le brancard tient le milieu ; il ne se range à droite qu'ensuite.
  const centre = (Z) => { Z.p.forEach((q, i) => { if (q[1] >= P.gy + 30) return; const k = ss(8, 30, q[1] - P.gy), d = wrap(Z.h[i] - N); q[0] = P.gx + (q[0] - P.gx) * k; if (abs(d) < 1.3) Z.h[i] = N + d * k; /* droit, sans toucher les vitres */ }); return Z; };
  const chemin = (C_, m) => { const Z = chemin_(C_, m); return Z && centre(Z); };
  const chemin_ = (C_, m) => {
    const L = K.H.west.amb, z = K.H.byId.sas, F = [P.gx, P.gy + CABINE], y = P.gy + 36, sas = (l) => l.n === z.node; if (m.from === L && sas(m.to)) { const [x] = endOf(m.to); return manoeuvre({ route: () => ({ pts: [F, [P.gx, y], [x, y], ...m.to.in], n0: 1, n1: m.to.in.length, hall: [] }) }, { from: { in: [F] }, to: m.to }, 0, [F, F]); }
    const l = { n: (K.H.west.corr.find((q) => abs(endOf(q)[0] - P.gx) < 3) || z).n || z.node, h: N, m: null, roll: true, in: [[P.gx, P.gy + 30], F] }; if (m.to === L) { C_.sort = true; if (sas(m.from)) { const [x] = endOf(m.from); return manoeuvre({ route: () => ({ pts: [...[...m.from.in].reverse(), [x, y], [P.gx, y], F], n0: m.from.in.length, n1: 1, hall: [] }) }, { from: m.from, to: { in: [F] } }, 0); } return manoeuvre(K.H, { from: m.from, to: l }, 4.2); } return m.from === L ? manoeuvre(K.H, { from: l, to: m.to }, 4.2, [F, F]) : null;
  };
  const repos = () => [P.gx, P.gy + CABINE, N];

  /* ---------- Le dessin ---------- */
  const mach = (name, x, y, z, h, nb, { a = 1, ombre = false, sol = 0, ink = 1, neige = false } = {}) => { const o = gl.row(a, ink, sol); if (o >= 0) { writeRigid(R, o, x, y, z, h, 1, 1, 1, nb); if (!neige) R[o + 227] -= 2; /* ni la piste ni l'appareil ne se couvrent de neige (gl.js) */ } return o; };
  const dessiner = () => {
    if (!P) return; const { x, y } = P, dt = K.dt, nuit = K.night, voit = (X, Y, z, m) => K.vue(X - z, Y - z, m) || K.vue(X, Y, m); ici = !!ev && present();
    if (voit(x, y, HAUT / 2, 105)) {
      let o = mach("helipont", x, y, 0, S_, 2); const v = vol(); if (o >= 0) { R[o + 229] = v ? (K.t % 1.4 < .9 ? 1.2 : .5) : .25 + .75 * min(1, nuit * 1.6); gl.draw("helipont", o); }
      o = mach("heligaine", P.gx, P.gy + 3.4, 0, S_, 1, { neige: true }); if (o >= 0) gl.draw("heligaine", o); o = mach("helicab", P.gx, P.gy + 3.4, cab, S_, 1, { sol: cab }); if (o >= 0) gl.draw("helicab", o, false); o = mach("heliverre", P.gx, P.gy + 3.4, 0, S_, 1, { a: .25, ink: 0 }); if (o >= 0) gl.draw("heliverre", o, false);
      // Les portes : deux vantaux en bas, deux en haut.
      for (const [i, Y, z] of [[1, P.gy + 2.8, FL], [0, P.gy - 33.4, HAUT]]) for (const s of [-1, 1]) { const l = 3.3 * (1 - .86 * portes[i]); thing("slab", P.gx + s * (6.6 - l), Y, z, S_, { hex: "#C9D8E2", sx: .2 * l, sy: .06, sz: 2.02, sh: false }); }
      o = mach("helimanche", P.gx - 4, P.gy - 6, 78, CAP + PI / 2 + .35 + .16 * sin(K.t * .7) + PI, 4, { sol: HAUT }); if (o >= 0) { const f = v && v[2] < 60 ? 1 : 0; manche += (f - manche) * min(1, 2 * dt); for (const i of [1, 2, 3]) turnBone(R, o, i, rig.helimanche[i], .05 * sin(K.t * (2.1 + 5 * manche) + i) + (1 - .6 * manche) * .1, .07 * sin(K.t * (1.7 + 4 * manche) - i)); gl.draw("helimanche", o, false); }
      if (nuit > .02) gl.pool(P.gx, P.gy + 8, FL + .06, 15, 12, 0, [.34 * nuit, .32 * nuit, .24 * nuit]);
    }
    const v = vol(); if (!v) return; const [X, Y, h, cap, tang, roul, al] = v, r = regime(), z = HAUT + h; om += (r - om) * min(1, 8 * dt); ang = wrap(ang + om * OM * dt); trace = wrap(trace + dt * (om > .55 ? 2.6 : om * OM));
    if (!voit(X, Y, z, 90)) return; const u = min_(), w = retour == null ? -1 : K.now - retour, coq = retour == null ? ss(-6, -5.4, u) : 1 - ss(5.7, 6.3, w), Z = z + .5 * sin(K.t * 1.7) * ss(0, 8, h) + (om > .1 ? .05 * sin(K.t * 47) * om : 0), flou = ss(.3, .52, om), pales = om < .5;
    const corps = (o) => { turnBone(R, o, 0, [0, 0, 20], tang, roul); for (let i = 1; i < 7; i++) R.copyWithin(o + i * 12, o, o + 12); turnBone(R, o, 1, rig.helico[1], 0, 0, ang, pales ? 1 : .001); turnBone(R, o, 2, rig.helico[2], ang * 3 % (2 * PI)); turnBone(R, o, 3, rig.helico[3], 0, 0, 1.9 * coq); turnBone(R, o, 4, rig.helico[4], 0, 0, -1.9 * coq); };
    let o = mach("helico", X, Y, Z, cap, 7, { a: al, sol: z }); if (o < 0) return; corps(o); const flash = K.t % 1.1 < .13; R[o + 233] = flash ? 1.5 : .2; R[o + 234] = 1; gl.draw("helico", o, false);
    // Le rotor lancé : un disque clair, et la trace de quatre pales qui dérive. Un quart des points de l'antialias, les mêmes pour les deux : des aplats nets, sans trame, et la trace remplace le disque au lieu de s'y ajouter.
    if (flou > .02) for (const [m, a] of [["heliflou", .25], ["helibrume", .25]]) { o = mach(m, X, Y, Z, cap, 1, { a: a * flou * al, ink: 0, sol: z }); if (o < 0) continue; turnBone(R, o, 0, [0, 0, 20], tang, roul); turnBone(R, o, 0, [0, 0, 32.6], 0, 0, m === "helibrume" ? trace : 0); gl.draw(m, o, false); }
    // Son ombre : au sol tant qu'il vole, sur la plateforme quand il s'y pose. On couche une copie de l'appareil glissée sous le sol, où on ne la voit pas.
    const ombre = (zs, k) => { if (k < .03) return; const d = z - zs, q = mach("helico", X + .4226 * d, Y - .7954 * d, -70, cap, 7, { sol: zs }); if (q < 0) return; corps(q); for (let i = 0; i < 7; i++) for (const j of [0, 1, 2, 4, 5, 6]) R[q + i * 12 + j] *= k; for (let i = 0; i < 7; i++) for (const [j, c] of [[3, X + .4226 * d], [7, Y - .7954 * d]]) R[q + i * 12 + j] = c + (R[q + i * 12 + j] - c) * k; gl.draw("helico", q); }, [bx0, by0, bx1, by1] = K.ville.bornes, sx = X + .4226 * z, sy = Y - .7954 * z;
    if (sx > bx0 + 60 && sx < bx1 - 60 && sy > by0 + 60 && sy < by1 - 60) ombre(0, ss(8, 34, h) * al); const pose_ = hyp(X - x, Y - y) < 20 ? 1 - ss(0, 30, h) : 0;
    if (pose_ > .03) { const d = h + 12, q = mach("heliombre", X + .4226 * d, Y - .7954 * d, HAUT + .32, cap, 2, { a: .25, ink: 0, sol: HAUT }); if (q >= 0) { for (let i = 0; i < 2; i++) for (const j of [0, 1, 4, 5]) R[q + i * 12 + j] *= pose_; turnBone(R, q, 1, [0, 0, 0], 0, 0, ang, pales ? 1 : .001); gl.draw("heliombre", q, false); } }
    if (C?.crew && cab > 45) for (const [b, k] of [...C.crew.map((a) => [a, 1]), [C, 1.1], [{ x: C.x + 6 * cos(C.h), y: C.y + 6 * sin(C.h) }, 1], [{ x: C.x - 6 * cos(C.h), y: C.y - 6 * sin(C.h) }, 1]]) if (b.x != null && C.al > .5 && !dansCab(b.x, b.y) && sol(b.x, b.y) === HAUT) { const q = mach("ombrerond", b.x + 1.4, b.y - 2.4, HAUT + .36, 0, 1, { a: .25, ink: 0, sol: HAUT }); if (q >= 0) { for (const j of [0, 1, 4, 5]) R[q + j] *= k; gl.draw("ombrerond", q, false); } }
    if (nuit > .02) { gl.pool(P.x, P.y, HAUT + .3, 50, 50, 0, [.16 * nuit, .17 * nuit, .15 * nuit]); if (h > 1) { const f = min(1, 60 / (h + 20)); const la = abs(X - P.x) < 50 && abs(Y - P.y) < 50 ? HAUT + .35 : K.ville.haut(X, Y) + .15; if (la > 40 || h < 90) gl.pool(X, Y, la, 20, 20, 0, [.5 * nuit * f, .48 * nuit * f, .38 * nuit * f]); /* le phare éclaire la plateforme, ou le sol dessous */ } if (flash && h < 40) gl.pool(X, Y, HAUT + .3, 40, 40, 0, [.35 * nuit, .05 * nuit, .04 * nuit]); }
  };
  /** Ce qui est à l'écran : là-haut, les gens se voient cinquante unités au-dessus de leur place au sol. */
  const voir = (f) => { K.vue = f; return ici ? (x, y, m) => f(x, y, m) || (sol(x, y) != null && f(x - HAUT, y - HAUT, m)) : f; };
  /** L'annonce, une fois, quand il se montre. */
  let dit = null; const annonce = () => { if (!ev || dit === ev || K.now < ev.t - AVANT_VOL + 1 || K.now > ev.t - 4) return false; dit = ev; return true; };
  return { load, pas, dessiner, voir, remise, chemin, repos, annonce, get ev() { return ev; }, get vol() { return vol(); }, get retour() { return retour; }, get port() { return P; }, get om() { return om; }, get cart() { return C; } };
};
