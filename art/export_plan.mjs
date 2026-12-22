// Écrit pour Blender le plan des urgences (scene.json) et les salles du jeu (kit.json) :  node art/export_plan.mjs
import { writeFileSync } from "node:fs";
import { props, BOUNDS } from "../site/assets/hero/plan.js";
import { MODULES, D, PITCH, AXIS } from "../site/assets/jeu/modules.js";
import { BOUNDS as B, GAL, STEP } from "../site/assets/jeu/hopital.js";
const out = (f, o) => writeFileSync(new URL(f, import.meta.url), JSON.stringify(o) + "\n"), p = (t, ...a) => ({ t, a });
out("./scene.json", { bounds: BOUNDS, props });
// Le terrain, d'un seul tenant : la rue, les places des ambulances, l'herbe. Le bâtiment se pose dessus, morceau par morceau.
const modules = { site: { w: 460, light: B, px: 2, props: [p("dehors"), p("bay", -21, 0), p("bay", -47, 0), p("bay", -73, 0), p("totem", -7, 101), p("benchOut", -9, 181), p("zebra", -127, 123, 46, 16, -113)] } };
// Chaque salle : ses sols, ses murs (celui du fond, celui de gauche, celui des portes), ses meubles. Le mur de droite est celui de la
// suivante. ombres : les murs d'à côté, qui font de l'ombre ici sans être dessinés.
const V = (x, a, b) => [x - .8, a, x + .8, b], Hz = (y, a, b) => [a, y - .8, b, y + .8];
for (const [id, m] of Object.entries(MODULES)) {
  const w = m.w, l = [p("floor", m.floor, 0, 0, w, D), p("floor", "corridor", 0, D, w, PITCH - D)];
  l.push(p("wall", 0, 0, w, 0, id === "hall" ? [[m.door, 17]] : []), ...(id === "hall" || id === "sas" ? [] : [p("wall", 0, 0, 0, D)])); if (!m.open) l.push(p("wall", 0, D, w, D, m.doors.map((d) => [d.x, d.w])));
  modules[id] = { w, light: [-1, -1, w + 1, PITCH + 1], px: 8, ombres: [Hz(PITCH, -.8, w + .8), V(w, 0, D)], props: [...l, ...m.props] };
}
// Les galeries : le long d'une salle (son mur à l'ouest), devant un couloir, le long du dehors.
const gal = (id, h, murs, ombres) => { modules[id] = { w: GAL, light: [-1, -1, GAL + 1, h + 1], px: 8, ombres, props: [p("floor", "corridor", 0, 0, GAL, h), ...murs] }; };
gal("galM", D, [p("wall", 0, 0, 0, D)], []); gal("galO", PITCH - D, [], [Hz(PITCH - D, -.8, GAL + .8)]); gal("galF", STEP, [p("facade", 0, 0, 0, STEP)], []);
modules.coin = { w: GAL, light: [-1, -1, GAL + 1, 20], px: 2, ombres: [], props: [p("armchair", 8.5, 8), p("armchair", 17.5, 8), p("poster", 10.5, 1.4)] };
// Les façades, et leur ombre sur l'herbe quand elle tombe dehors (au nord et à l'est).
const fac = (id, ...a) => { modules[id] = { w: 20, light: [-3, -3, 30, 75], px: 1, ombres: [], props: a }; };
for (const w of [20, GAL]) { fac("fn" + w, p("facade", 0, 0, w, 0), p("ombree", 1.5, -6.6, w + 1.5, 0)); fac("fs" + w, p("facade", 0, 0, w, 0)); }
fac("fe72", p("facade", 0, 0, 0, PITCH), p("ombree", 0, -4, 4, PITCH - 4)); fac("fe36", p("facade", 0, 0, 0, STEP), p("ombree", 0, -4, 4, STEP - 4)); fac("fo72", p("facade", 0, 0, 0, PITCH)); fac("foPorte", p("facade", 0, 0, 0, PITCH, [[AXIS, 19]]));
out("./kit.json", { modules }); console.log("scene.json :", props.length, "éléments ; kit.json :", Object.keys(modules).length, "morceaux");
