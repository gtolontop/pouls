// Écrit pour Blender le plan des urgences (scene.json) et les salles du jeu (kit.json) :  node art/export_plan.mjs
import { writeFileSync } from "node:fs";
import { props, BOUNDS } from "../site/assets/hero/plan.js";
import { MODULES, D, PITCH, AXIS } from "../site/assets/jeu/modules.js";
import { GAL, STEP, TOURNE } from "../site/assets/jeu/hopital.js";
const out = (f, o) => writeFileSync(new URL(f, import.meta.url), JSON.stringify(o) + "\n"), p = (t, ...a) => ({ t, a });
out("./scene.json", { bounds: BOUNDS, props });
// Le terrain, d'un seul tenant : la rue, les places des ambulances, l'herbe. Le bâtiment se pose dessus, morceau par morceau.
const modules = { site: { w: 460, light: [-139,-140,620,440], px: 2, props: [p("dehors"), p("bay", -21, 0), p("bay", -47, 0), p("bay", -73, 0), p("totem", -7, 101), p("benchOut", -9, 181), p("zebra", -127, 123, 46, 16, -113)] } };
// Chaque salle : ses sols et ses meubles. Ses murs sont calculés avec le plan (jeu/murs.js) ; ici, ils ne font que leur ombre au sol
// (ombres), sans être dessinés : celui du fond, celui de gauche, celui de droite, celui des portes, et celui de la rangée suivante.
const V = (x, a, b) => [x - .9, a, x + .9, b], Hz = (y, a, b) => [a, y - .9, b, y + .9], perce = (y, w, trous) => { const l = []; let u = -.9; for (const [c, e] of [...trous].sort((p, q) => p[0] - q[0])) { if (c - e / 2 - .5 > u) l.push(Hz(y, u, c - e / 2)); u = c + e / 2; } l.push(Hz(y, u, w + .9)); return l; };
for (const [id, m] of Object.entries(MODULES)) for (const v of TOURNE.includes(id) ? [0, 1] : [0]) {
  const w = m.w, seuil = id === "hall" || id === "sas";
  modules[v ? id + "V" : id] = { w, ...(v && { v }), light: v ? [-1, -1, PITCH + 1, w + 1] : [-1, -1, w + 1, PITCH + 1], px: 8, ombres: [Hz(PITCH, -.9, w + .9), V(w, 0, D), V(0, 0, D), ...perce(0, w, id === "hall" ? [[m.door, 17]] : []), ...(m.open ? [] : perce(D, w, m.doors.map((d) => [d.x, d.w])))], props: [p("floor", m.floor, 0, 0, w, D), p("floor", "corridor", 0, D, w, PITCH - D), ...m.props] };
}
// Les galeries : le long d'une salle, devant un couloir, le long du dehors ; et le coin où l'on s'assoit, au bout.
const gal = (id, h, ombres) => { modules[id] = { w: GAL, light: [-1, -1, GAL + 1, h + 1], px: 8, ombres, props: [p("floor", "corridor", 0, 0, GAL, h)] }; };
gal("galM", D, [V(0, 0, D)]); gal("galO", PITCH - D, [Hz(PITCH - D, -.9, GAL + .9)]); gal("galF", STEP, [V(0, 0, STEP)]); gal("galD", 12, [V(0, 0, 12)]); gal("galP", 2, [V(0, 0, 2)]);
// Une passerelle : le couloir d'une rangée, prolongé au-delà de ses salles.
for (const [id, l] of [["ponF", 40], ["ponD", 12], ["galP_", 2]]) modules[id] = { w: l, light: [-1, -1, l + 1, PITCH - D + 1], px: 8, ombres: [Hz(0, 0, l), Hz(PITCH - D, 0, l)], props: [p("floor", "corridor", 0, 0, l, PITCH - D)] };
const coin = (id, ...a) => { modules[id] = { w: GAL, light: [-1, -1, GAL + 1, 20], px: 2, ombres: [], props: a }; };
coin("coin", p("armchair", 8.5, 8), p("armchair", 17.5, 8), p("poster", 10.5, 1.4)); coin("coin2", p("vending", 3.4, 1.3), p("fountain", 15.4, 1.3), p("poubelle", 22.6, 3)); coin("coin3", p("sofa", 13.6, 7), p("tele", 8.6, 1.4));
out("./kit.json", { modules }); console.log("scene.json :", props.length, "éléments ; kit.json :", Object.keys(modules).length, "morceaux");
