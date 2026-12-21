// Écrit le plan du jeu pour Blender :  node art/export_plan.mjs
import { writeFileSync } from "node:fs";
import { props, BOUNDS } from "../site/assets/hero/plan.js";
writeFileSync(new URL("./scene.json", import.meta.url), JSON.stringify({ bounds: BOUNDS, props }) + "\n");
console.log("art/scene.json :", props.length, "éléments");
