// Ce que l'on voit d'un événement rare (evenements.js). Du décor seulement : la garde est déjà écrite, et rien ici n'y touche.
//   L'accident de car : un médecin et une aide attendent les blessés dans le sas, un chariot de couvertures entre eux.
//   La canicule : des ventilateurs, de l'eau à l'entrée, des gens qui ont chaud. La grippe : des masques à l'entrée, et chacun porte le sien.
//   Le scanner : un technicien traverse l'hôpital, ouvre sa caisse à outils devant l'anneau, répare, repart.
import { D } from "./modules.js";
import { FL, endOf } from "./hopital.js";

const N = -Math.PI / 2, S_ = Math.PI / 2, O_ = Math.PI, { cos, sin, hypot: hyp } = Math;

/** K : ce que vue.js prête (S, H, now, t, thing, vis, foule). */
export const createRares = (K) => {
  let E = null, fait = false, poste = null, outils = null, equipe = [];
  const load = () => { E = K.S.garde.evenement || null; fait = false; poste = outils = null; equipe = []; };
  /** Cet événement est-il en cours ? */
  const est = (cle) => !!E && E.cle === cle && K.now >= E.t && K.now < E.fin + .01;
  // Un poste contre un mur du couloir, face à l'entrée : quelqu'un, et sa table à côté.
  const accueil = (nom, doing) => {
    const F = K.foule, G = F.outils, h = K.H.byId.hall, [x0, y0] = h.glo(26, D + 8), l = F.niches.filter((q) => G.bon(q)).sort((a, b) => hyp(endOf(a)[0] - x0, endOf(a)[1] - y0) - hyp(endOf(b)[0] - x0, endOf(b)[1] - y0))[0]; if (!l) return;
    const a = G.metier("as", "rare", { doing, nom, f: true }), [x, y] = endOf(l), d = Math.sign(cos(l.h)) || 1; G.pose_(a, l); G.prend(l, a); poste = { x: x + 8.4 * d, y: y - 1.6, h: S_ }; G.fais(a, "rare", (function* () { while (E) { a.fixed = true; const u = Math.floor(K.t / 6 + a.seed) % 4; a.th = u === 3 ? N : S_ * .5 + (d < 0 ? S_ : 0); G.pose(a, u === 3 ? "care" : "distribue"); yield; } })());
  };
  const commence = () => {
    const F = K.foule, G = F.outils, H = K.H;
    if (E.cle === "grippe") accueil("Inès", "distribue des masques"); if (E.cle === "canicule") accueil("Paola", "distribue de l'eau fraîche");
    if (E.cle === "car") { const z = H.byId.sas; equipe = [["med", 17.5, "trie les blessés du car", "write", "Dr Morel"], ["as", 47.5, "prépare les couvertures", "care", "Lila"]].map(([r, x, doing, p, nom], i) => { const l = F.lieu(z, z.cap(i ? N : O_), z.glo(x, D - 2), z.glo(x, i ? 36 : 40)), a = G.metier(r, "rare", { doing, nom, f: !!i }); G.fais(a, "rare", (function* () { G.pose_(a, F.lieu(z, z.cap(N), z.glo(76, D + 6))); yield* G.va(a, l, { v: 22, pas: "walk" }); while (est("car")) { a.fixed = true; const u = Math.floor(K.t / 7 + i) % 3; G.pose(a, i ? (u ? "care" : "look") : u ? p : "look"); yield; } yield* G.sort(a); })()); return a; }); const [x, y] = z.glo(47.5, 31); poste = { x, y, h: z.cap(S_), car: true }; }
    if (E.cle === "scanner") { const z = H.byId.scan; if (!z) return; const l = F.lieu(z, z.cap(O_), z.glo(z.m.door, D - 4), z.glo(z.m.door, D - 10), z.glo(28, 30), z.glo(20, 25)), a = G.metier("tech", "rare", { doing: "vient réparer le scanner", nom: "Bruno", f: false }); a.porte_ = ["bag"]; a.tient = "bag"; G.pose_(a, G.rue());
      G.fais(a, "rare", (function* () { yield* G.va(a, l, { v: 30, pas: "walk" }); a.porte_ = null; a.tient = null; a.doing = "répare le scanner"; outils = { x: z.glo(25.4, 28)[0], y: z.glo(25.4, 28)[1], h: z.cap(.5), z }; while (est("scanner")) { a.fixed = true; a.th = z.cap(O_); G.pose(a, ["fouille", "care", "care", "look", "phoneCall"][Math.floor(K.t / 8) % 5]); yield; } outils = null; a.porte_ = ["bag"]; a.tient = "bag"; a.doing = "a réparé le scanner"; yield* G.sort(a); })()); }
  };
  const pas = () => { if (!E || fait || K.now < E.t || !K.foule.outils) return; fait = true; commence(); };
  const B = (x, y, z, h, hex, sx, sy, sz, sh = false) => K.thing("slab", x, y, z, h, { hex, sx, sy, sz, sh });
  const dessiner = () => {
    if (!E || !fait) return;
    if (poste && K.vis(poste.x, poste.y, 14) && (!poste.car || est("car"))) {
      // La table, sous sa nappe : le bord long est u.
      const { x, y, h } = poste, c = cos(h - S_), s = sin(h - S_), P = (u, v) => [x + c * u - s * v, y + s * u + c * v], T = FL + 7.1, rond = (p, z, hex, r, l) => K.thing("dot", ...p, T + z, 0, { hex, sx: r, sy: r, sz: l, sh: false }), a = h - S_;
      B(x, y, FL + .3, a, { grippe: "#5D7FC9", canicule: "#2FA39A", car: "#8C97A6" }[E.cle], .9, .43, .62, true); B(x, y, FL + 6.5, a, "#FFFFFF", .94, .47, .06);
      if (E.cle === "grippe") { for (const u of [-2.9, -.4]) { B(...P(u, -.6), T, a, "#9CC9EE", .21, .14, .11); B(...P(u, -.6), T + 1.1, a, "#FFFFFF", .13, .08, .02); } B(...P(2.4, .4), T, a, "#BFDDF5", .16, .1, .035); rond(P(2.5, -1.2), .7, "#FFFFFF", .09, .17); rond(P(2.5, -1.2), 1.7, "#22A6C7", .05, .05); }
      if (E.cle === "canicule") { for (const u of [-3.4, -2.2, -1]) { rond(P(u, -.9), 1, "#8FD0F0", .1, .24); rond(P(u, -.9), 2.3, "#2E6FB7", .055, .05); } for (let i = 0; i < 6; i++) rond(P(.6 + 1.1 * (i % 3), -.9 + 1.4 * (i > 2)), .4, "#FFFFFF", .075, .1); }
      if (E.cle === "car") for (let i = 0; i < 6; i++) B(...P(-2.6 + 2.6 * (i % 3), .1 * (i % 2)), T + (i > 2 ? .5 : 0), a, i > 2 ? "#F2C14E" : "#DDA62F", .21, .24, .048);
    }
    if (outils && K.vis(outils.x, outils.y, 12)) { const { x, y, h } = outils; B(x, y, FL, h, "#D9483B", .42, .22, .2, true); B(x - 1, y + 1.6, FL + 2, h, "#B93A30", .42, .03, .14); for (const [i, c] of ["#8FA3B8", "#FFCB47", "#5B6B80"].entries()) B(x - 1.1 + i, y, FL + 1.9, h + .3 * (i - 1), c, .05, .16, .05); B(x - 4.4, y + 3.2, FL, h - .4, "#8FA3B8", .2, .05, .03); }
  };
  return { load, pas, dessiner, est, get evenement() { return E; } };
};
