// Le modèle retombe-t-il sur les vrais services ? 300 jours simulés, comparés à l'enquête Urgences 2023 de la DREES.
//   node art/calibrage.mjs [jours = 300]
import { P, MOTIFS, SCHED, arrivals, run } from "../site/assets/hero/engine.js";
import { TRAUMA, GASTRO, CARDIO } from "../site/assets/hero/data.js";
const J = +(process.argv[2] || 300), q = (a, k) => { a = a.filter(Number.isFinite).sort((x, y) => x - y); return a[Math.floor(k * (a.length - 1))]; };
const all = []; for (let s = 0; s < J / 6; s++) all.push(...run(arrivals(77 + s * 31, 0, 7 * 1440), SCHED(), { aval: 1 }, 0, 9 * 1440).filter((p) => p.t >= 1440 && !p.open));
const pc = (l, f) => 100 * l.filter(f).length / l.length, hm = (m) => `${Math.floor(m / 60)} h ${String(Math.round(m % 60)).padStart(2, "0")}`;
const full = all.filter((p) => !p.psa && !p.reoriented && p.outAt), home = full.filter((p) => !p.hosp), hosp = full.filter((p) => p.hosp), los = (l) => l.map((p) => p.outAt - p.t);
const sev = [full.filter((p) => p.grav > 2), full.filter((p) => p.grav === 2), full.filter((p) => p.grav === 1)], rows = [], row = (n, v, d) => rows.push({ mesure: n, modèle: v, DREES: d }), r1 = (x) => (Math.round(x * 10) / 10).toString().replace(".", ",");
row("tri sévère / intermédiaire / léger, %", sev.map((l) => r1(100 * l.length / full.length)).join(" / "), "11,2 / 37,8 / 51,1");
row("moins de 15 ans, 65 et plus, 75 et plus, %", [pc(all, (p) => p.age < 15), pc(all, (p) => p.age >= 65), pc(all, (p) => p.age >= 75)].map(r1).join(" / "), "23 / 22 / 14"); row("âge moyen", r1(all.reduce((s, p) => s + p.age, 0) / all.length), "39,5");
row("traumatologie / gastro / cardio, %", [TRAUMA, GASTRO, CARDIO].map((l) => r1(pc(all, (p) => l.includes(p.motif)))).join(" / "), "33 / 10 / 10");
row("biologie / radio / scanner-écho, %", [pc(full, (p) => p.bio), pc(full, (p) => p.radio), pc(full, (p) => p.scan)].map(r1).join(" / "), "40 / 32 / 17"); row("hospitalisés, %", r1(pc(full, (p) => p.hosp)), "16,1"); row("dont 75 ans et plus, %", r1(pc(full.filter((p) => p.age >= 75), (p) => p.hosp)), "40"); row("hospitalisés par niveau, %", sev.map((l) => r1(pc(l, (p) => p.hosp))).join(" / "), "39,5 / 23,8 / 5,3");
row("partis sans attendre, %", r1(pc(all, (p) => p.psa)), "3,4"); row("réorientés, %", r1(pc(all, (p) => p.reoriented)), "3,4");
const tri = full.map((p) => p.triAt - p.t), care = full.map((p) => Math.max(0, p.careAt - p.triAt)); row("enregistrement → tri, médiane / 9e décile", `${Math.round(q(tri, .5))} / ${Math.round(q(tri, .9))} min`, "8 / 30 min"); row("tri → prise en charge, médiane / 9e décile", `${Math.round(q(care, .5))} / ${Math.round(q(care, .9))} min`, "16 / 130 min");
row("  par niveau, médiane", sev.map((l) => Math.round(q(l.map((p) => Math.max(0, p.careAt - p.triAt)), .5))).join(" / "), "10 / 19 / 20 min"); row("avant le médecin, médiane", `${Math.round(q(full.map((p) => p.wait), .5))} min`, "—");
row("durée, retour à domicile", hm(q(los(home), .5)), "2 h 16 (41 à 80 passages)"); row("durée, hospitalisés", hm(q(los(hosp), .5)), "4 h 20 (41 à 80 passages)"); row("durée totale, médiane / 3e quartile", hm(q(los(full), .5)) + " / " + hm(q(los(full), .75)), "3 h 10 / 5 h 30 (tous services)");
const bed = hosp.map((p) => p.bedAt - p.decAt); row("recherche du lit, médiane / 9e décile", `${Math.round(q(bed, .5))} min / ${hm(q(bed, .9))}`, "10 min / 6 h 10"); row("passages par jour", r1(all.length / (J / 6 * 6)), "41 à 80"); console.table(rows);
if (process.argv[3]) for (const [i, m] of MOTIFS.entries()) console.log(m[0].padEnd(30), r1(pc(all, (p) => p.motif === i)));
