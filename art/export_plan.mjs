// Écrit pour Blender le plan des urgences (scene.json) et les salles du jeu (kit.json) :  node art/export_plan.mjs
import { writeFileSync } from "node:fs";
import { props, BOUNDS } from "../site/assets/hero/plan.js";
import { MODULES, D, PITCH, AXIS } from "../site/assets/jeu/modules.js";
import { X1, Y1, BOUNDS as B, trees } from "../site/assets/jeu/hopital.js";
const out = (f, o) => writeFileSync(new URL(f, import.meta.url), JSON.stringify(o) + "\n"), p = (t, ...a) => ({ t, a });
out("./scene.json", { bounds: BOUNDS, props });
// Chaque salle : ses sols, ses murs (celui du fond, celui de gauche, celui de la porte), ses meubles. Le mur de droite est celui de la suivante.
const modules = { site: { w: X1, light: B, px: 3, props: [p("site", 0, 0, X1, Y1), p("wall", 0, 0, 0, Y1, [[AXIS, 17], [PITCH + AXIS, 17]], 2.6), p("wall", 0, 0, X1, 0, [], 2.6), p("wall", X1, 0, X1, Y1, [], 2.6), p("wall", 0, Y1, X1, Y1, [], 2.6),
  p("bay", -20, 18), p("bay", -47, 18), p("totem", -7, 92), p("benchOut", -9, 157), p("zebra", -110, 114, 46, 16), p("shade", ...trees.map((q) => [q.m, q.x, q.y, q.s]))] } };
for (const [id, m] of Object.entries(MODULES)) {
  const w = m.w, l = [p("floor", m.floor, 0, 0, w, m.pass ? PITCH : D)]; if (!m.pass) l.push(p("floor", "corridor", 0, D, w, PITCH - D));
  if (id === "hall") l.push(p("wall", 0, 0, w, 0, [[m.door, 17]])); else { l.push(p("wall", 0, 0, 0, D)); if (!m.pass) l.push(p("wall", 0, 0, w, 0), p("wall", 0, D, w, D, [[m.door, m.dw]])); }
  modules[id] = { w, light: [-1, -1, w + 1, PITCH + 1], px: 8, props: [...l, ...m.props] };
}
out("./kit.json", { modules }); console.log("scene.json :", props.length, "éléments ; kit.json :", Object.keys(modules).length, "salles");
