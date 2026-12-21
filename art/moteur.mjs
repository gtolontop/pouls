// L'essai du moteur : ce que Pouls conseille à 16 h, et le temps que cela lui prend.   node art/moteur.mjs
import * as M from "../site/assets/hero/engine.js";
import { createSim } from "../site/assets/hero/sim.js";
const S = createSim(); for (let i = 0; i < 30 * 60 * 5; i++) S.tick(1 / 30);
const t0 = performance.now(), r = M.advise({ now: S.clock, sched: S.sched, init: S.snapshot(), events: S.known() }); console.log(Math.round(performance.now() - t0), "ms"); console.dir(r, { depth: 2 });
