// Les urgences calibrées (/urgences/) : ce fichier fait avancer la simulation (sim.js), dessine
// chacun là où il est (gl.js, anim.js), pose les repères par-dessus, et tient les panneaux et les conseils de Pouls.
import { P, MOTIFS, SCHED, ROLES, hourOf, prepare } from "./engine.js";
import { createSim, RATE } from "./sim.js";
import { DETAIL, DAYS, triLevel } from "./data.js";
import { createGL } from "./gl.js";
import { attente, iso as proj } from "../jeu/attente.js";
import { G, setPivots, animate, poser, lacher, writeBody, writeRigid, writeStick, turnBone } from "./anim.js";
import { rgb, dress } from "./cast.js";
import * as L from "./plan.js";
import { villeDe, batirVille } from "../jeu/ville.js";
import { enSaison } from "../jeu/flore.js";

window.jeuLu = true; try { sessionStorage.removeItem("relance"); } catch {}
// L'attente (attente.js) : les salles du service, au cadrage que prendra la caméra (resize, plus bas).
const PLAN = { rects: [[0, 0, L.X1, L.Y1]], entree: [0, 128], couloirs: [[4, 61, L.X1 - 4, 61], [88, 122, L.X1 - 4, 122]], salles: [[0, 0, 56, 50], ...L.BOX_X.map((x) => [x, 0, x + 32, 50]), [248, 0, L.X1, 50], [0, 72, 52, 100], [52, 72, 84, 104], [100, 72, 164, 112], [164, 72, 196, 112], [196, 72, 228, 112], [244, 72, L.X1, 112], [0, 100, 52, 182], [58, 160, 84, 182], [84, 132, 122, 182], [122, 132, 174, 182], [174, 132, 206, 182], [206, 132, 238, 182], [238, 132, 270, 182], [270, 132, L.X1, 182]] };
const cadrage = (W, H) => { const mob = W < 690, [a, b, c, d] = mob ? L.FRAME_SM : L.FRAME, x0 = proj(a, d)[0], x1 = proj(c, b)[0], y0 = (a + b) / 2, y1 = (c + d) / 2; return { x: (x0 + x1) / 2, y: (y0 + y1) / 2, ox: W / 2, oy: mob ? H / 2 : H / 2 + 6, k: mob ? Math.max((W - 10) / (x1 - x0), H / (y1 - y0)) : Math.min((W - 20) / (x1 - x0), (H - 6) / (y1 - y0)) * (H > W ? 1.4 : 1) }; };

const app = document.querySelector(".app");
if (app) start().catch((e) => { console.warn(e); still(); });
// Sans WebGL 2 : l'image du service, sans vie mais juste.
function still() { app.classList.add("still"); const i = new Image(); i.src = "/assets/art/scene.webp"; i.alt = "Le plan des urgences"; app.querySelector(".plan").replaceChildren(i); }

// Le moteur de rendu sait dessiner la ville du jeu quand il charge les salles du jeu (kit). Ici, à leur place, un seul bâtiment au même format :
// urgences.json (art/urgences.mjs), avec sa propre lumière. On détourne donc trois adresses, le temps de ce chargement.
function charger(cv, base, ver) {
  const ICI = { "kit.json": "urgences.json", "kit.bin.gz": "urgences.bin.gz", "kit.webp": "light.webp" };
  const vrai = window.fetch; window.fetch = (u, o) => vrai.call(window, typeof u === "string" && u.startsWith(base) ? u.replace(/[^/?]+(?=\?|$)/, (n) => ICI[n] || n) : u, o);
  return createGL(cv, base, ver, true).finally(() => (window.fetch = vrai));
}
async function start() {
  const plan = app.querySelector(".plan"), cv = plan.querySelector("canvas.gl"), ov = plan.querySelector("canvas.ov"), g2 = ov.getContext("2d"), $ = (s) => app.querySelector(s);
  const A = attente(plan, cadrage); A.plan(PLAN);
  const params = new URLSearchParams(location.search), toasts = [], S = createSim({ toast: (msg, kind) => { toasts.push({ msg, kind }); if (toasts.length > 3) toasts.splice(1, 1); }, sched: SCHED() });
  // Le service tourne déjà quand on arrive : deux heures jouées d'avance, à grands pas, puis le rythme normal. Cela se fait par tranches, avec la ville, pendant que les modèles arrivent.
  const davance = (async () => { let f = 0; const souffle = async () => { if (performance.now() < f) return; await new Promise((r) => setTimeout(r)); f = performance.now() + 20; }; S.rate = .5; for (let i = 0, n = Math.min(4000, +(params.get("t") || 240)) * 15; i < n; i++) { if (i % 10 === 0) await souffle(); S.tick(1 / 15); } S.rate = RATE.fast; for (const g = batirVille(L.terrain); !g.next().done;) await souffle(); })();
  cv.addEventListener("webglcontextlost", still);      // la carte graphique a lâché : l'image, plutôt qu'un cadre vide
  const gl = await charger(cv, "/assets/art/", "?v=70"); if (!gl) return still(); A.etape(.1); await davance; A.etape(.1);
  const VILLE = enSaison(villeDe(L.terrain)); gl.layout = [{ m: "service", x: 0, y: 0, z: 0, in: true }]; gl.ville = VILLE; setPivots(gl.lib);

  /* ---------- La caméra : cam.x, cam.y, le point du dessin au centre de la zone libre ; cam.k, les pixels par unité ---------- */
  const C30 = Math.cos(Math.PI / 6), iso = (x, y, z = 0) => [(x - y) * C30, (x + y) / 2 - z];
  const box = ([x0, y0, x1, y1]) => { const c = [[x0, y0], [x1, y0], [x0, y1], [x1, y1]].map((q) => iso(...q)), u = c.map((q) => q[0]), v = c.map((q) => q[1]); return [Math.min(...u), Math.min(...v), Math.max(...u), Math.max(...v)]; };
  const cam = { x: 0, y: 0, k: 3, cx: 0, cy: 0, user: false }, LIM = box([-60, -20, L.X1 + 10, L.Y1 + 14]);
  let W = 0, H = 0, kMin = 1.5, speed = matchMedia("(prefers-reduced-motion: reduce)").matches ? 0 : 1, sel = null, hov = null, seen = true;
  const clamp = () => { cam.k = Math.max(kMin, Math.min(13, cam.k)); cam.x = Math.max(LIM[0], Math.min(LIM[2], cam.x)); cam.y = Math.max(LIM[1], Math.min(LIM[3], cam.y)); };
  const toScreen = (x, y, z) => { const [u, v] = iso(x, y, z); return [cam.cx + (u - cam.x) * cam.k, cam.cy + (v - cam.y) * cam.k]; };
  // La finesse du rendu : deux points par pixel, même sur un écran simple ; on baisse d'un cran si la machine ne suit pas.
  const FIN = [2, 1.5]; let fin = 0, slow = 0, cnt = 0; const pace = (ms) => { if (ms > 250) return; slow += ms; if (++cnt < 90) return; if (slow / cnt > 25 && fin < 1) gl.pr = FIN[++fin]; slow = cnt = 0; };
  const resize = () => {
    const r = plan.getBoundingClientRect(); if (r.width < 60 || r.height < 60) return; W = Math.round(r.width); H = Math.round(r.height);
    const mob = W < 690; cam.cx = W / 2; cam.cy = mob ? H / 2 : H / 2 + 6; const b = box(mob ? L.FRAME_SM : L.FRAME), all = box(L.FRAME); kMin = Math.min(W / (all[2] - all[0]), H / (all[3] - all[1])) * .7; gl.pr = FIN[fin];
    if (!cam.user) { cam.k = mob ? Math.max((W - 10) / (b[2] - b[0]), H / (b[3] - b[1])) : Math.min((W - 20) / (b[2] - b[0]), (H - 6) / (b[3] - b[1])) * (H > W ? 1.4 : 1); cam.x = (b[0] + b[2]) / 2; cam.y = (b[1] + b[3]) / 2; } clamp();
    const d = Math.min(2, devicePixelRatio || 1); ov.width = W * d; ov.height = H * d;
  };
  const zoomAt = (sx, sy, k) => { const wx = cam.x + (sx - cam.cx) / cam.k, wy = cam.y + (sy - cam.cy) / cam.k; cam.k = Math.max(kMin, Math.min(13, k)); cam.x = wx - (sx - cam.cx) / cam.k; cam.y = wy - (sy - cam.cy) / cam.k; cam.user = true; clamp(); };

  /* ---------- Le dessin de ce qui vit ---------- */
  const R = gl.rows, WHITE = [1, 1, 1], pal = (o, cols) => { for (let j = 0; j < 8; j++) { const c = cols[j] || WHITE, q = o + (48 + j) * 4; R[q] = c[0]; R[q + 1] = c[1]; R[q + 2] = c[2]; R[q + 3] = 1; } };
  const solid = (o, hex) => pal(o, Array(8).fill(rgb(hex))), sin = Math.sin, PI = Math.PI;
  const floorZ = (x, y) => (x > -1 && x < L.X1 + 1 && y > -1 && y < L.Y1 + 1 ? L.FL : VILLE.sol(x, y));
  const alphaOf = (a) => Math.min(a.fading != null ? 1 - (S.t - a.fading) / .6 : 1, a.fadeIn != null ? (S.t - a.fadeIn) / .6 : 1);
  const vis = (x, y, m = 30) => { const [sx, sy] = toScreen(x, y, 6), p = m * cam.k; return sx > -p && sx < W + p && sy > -p && sy < H + p * 1.4; };
  const thing = (name, x, y, z, h, { hex = null, a = 1, sx = 1, sy = sx, sz = sx, nb = 1, sh = true, ink = 1 } = {}) => { const o = gl.row(a, ink, floorZ(x, y)); if (o < 0) return -1; writeRigid(R, o, x, y, z, h, sx, sy, sz, nb); if (hex) solid(o, hex); gl.draw(name, o, sh); return o; };
  const rig = gl.lib.rigs, HIDE = { crutches: /^(sit|lie|ride)/, cane: /^(sit|lie|ride)/, teddy: /^lie/ };
  const pose = (a, moving) => {
    if (a.on || a.lying || a.sitting) return a.pose; if (a.pushing) { const g = a.pushing; return g.segs.length || Math.abs(g.vel) > 1.2 ? "push" : a.pose !== "idle" ? a.pose : "pushIdle"; }
    if (moving) return a.pose === "escort" ? "escort" : a.walk; return a.pose === "idle" && a.walk === "crutch" ? "crutchIdle" : a.pose;
  };
  // Le balai : dans le seau qui roule devant, puis sur le sol, trempé de temps en temps. Les deux mains tiennent le manche.
  const mopping = (a, A, dt) => {
    const B = a.cleans, m = a.mop || (a.mop = { f: [B.x, B.y, L.FL + 2.2], c: 0 }), fx = Math.cos(a.h), fy = Math.sin(a.h), on = a.pose === "sweep"; let f = [B.x, B.y, L.FL + 2.2]; A.sway = 0;
    if (on) { const k = (m.c += dt) % 7.5; if (k < 1.5) f[2] += 3 * Math.abs(sin(k / 1.5 * PI * 2)); else { const q = (k - 1.5) * 2.7, s = sin(q), d = 6.6 + 2.6 * (k - 1.5) / 6; A.sway = s; f = [a.x + fx * d - fy * s * 3.4, a.y + fy * d + fx * s * 3.4, L.FL + .02]; } } else m.c = 0;
    const u = Math.min(1, 14 * dt); for (let i = 0; i < 3; i++) m.f[i] += (f[i] - m.f[i]) * u; if (a.pose === "care") { A.grip = null; return false; }
    const z = floorZ(a.x, a.y); m.top = [a.x + fx * 2.3 - fy * .5, a.y + fy * 2.3 + fx * .5, z + 12.2]; const l = Math.hypot(m.top[0] - m.f[0], m.top[1] - m.f[1], m.top[2] - m.f[2]) || 1, up = (m.top[2] - m.f[2]) / l, at = (h) => { const d = Math.max(3, Math.min(12.8, (h - m.f[2] + z) / up)); return m.f.map((v, i) => v + (m.top[i] - v) / l * d); }; A.grip = [at(8.2), at(11)]; return true;
  };
  const person = (a, dt) => {
    if (a.hidden) return; const al = alphaOf(a); if (al <= .02) return;
    const A = a.act || (a.act = { ...a.look, seed: a.seed, cough: 0, hop: 0 }), z = floorZ(a.x, a.y) + (a.z || 0); let d = a.px == null ? 0 : Math.hypot(a.x - a.px, a.y - a.py); if (d > 6 + 40 * dt) d = 0; const mx = d ? a.x - a.px : 0, my = d ? a.y - a.py : 0; a.px = a.x; a.py = a.y;
    if (!vis(a.x, a.y, 18)) { a.body.hx = a.x; a.body.hy = a.y; a.body.hz = z + 13; a.off = true; return; } a.off = false;
    A.seatZ = a.seatZ; A.bedZ = a.bedZ; A.toward = a.toward; A.cpr = a.cpr; A.back = a.on ? (/Out|Sleep/.test(a.pose) ? .15 : .55) : .12; if (a.coughs) { A.cough = a.coughs; a.coughs = 0; } if (a.hop) { A.hop = a.hop; a.hop = 0; }
    const v = dt > 0 ? d / dt : 0, moving = a.follow ? v > 3 : a.path.length > 0 && v > .6, mop = a.cleans && mopping(a, A, dt), ps = pose(a, moving && !a.gliding), lie = ps.startsWith("lie"); a.shown = ps;
    // Les pas suivent la direction où l'on va, vue du corps ; les pieds posés restent où ils sont (anim.js).
    const ux = Math.cos(a.h), uy = Math.sin(a.h), vf = mx * ux + my * uy, vl = mx * uy - my * ux, D = (a.dir ??= [0, 1]), rec = vf < -.35 * Math.abs(vl) ? true : vf > .35 * Math.abs(vl) ? false : !!a.rec, lv = Math.hypot(vf, vl), marche = /^(walk|limp|push)$/.test(ps), debout = !a.on && !a.lying && !a.sitting && !a.gliding && !/^(sit|lie|ride|recl|play|crutch)/.test(ps); a.rec = rec;
    if (lv > .02) { const g = rec ? -1 : 1, k = Math.min(1, 14 * dt); D[0] += (vl / lv * g - D[0]) * k; D[1] += (vf / lv * g - D[1]) * k; } A.cote = debout ? Math.min(1, Math.abs(D[0])) : 0;
    animate(a.body, A, ps, dt, rec ? -d : d, lie || /^(sit|ride)/.test(ps) ? (a.sitting && a.held !== "bag" ? a.held : null) : a.held);
    if (debout) poser(a.body, A, a.x, a.y, a.h, dt, marche, D, rec); else lacher(a.body);
    const o = gl.row(al, 1.2, floorZ(a.x, a.y)); if (o < 0) return; pal(o, a.look.pal); writeBody(R, o, a.body, A, a.x, a.y, z, a.h);
    const add = a.add.filter((n) => !(HIDE[n] && HIDE[n].test(ps))); if (lie && a.cover) add.push("blanket"); for (const m of dress(a.look, { gown: a.gown, add })) gl.draw(m, o); gl.draw(a.body.cur[G.MO] > .3 ? "mouthO" : "mouth", o, false);
    if (mop) { const q = gl.row(1, 1, L.FL); if (q >= 0) { writeStick(R, q, a.mop.f, a.mop.top, a.h + PI / 2); gl.draw("mopstick", q); } }
  };
  const cartOf = (g, dt) => {
    if (g.hidden) return; const al = alphaOf(g); if (al <= .02 || !vis(g.x, g.y)) return; const z = floorZ(g.x, g.y), n = rig[g.model].length, o = gl.row(al, 1, z); if (o < 0) return; writeRigid(R, o, g.x, g.y, z, g.h, 1, 1, 1, n);
    if (g.model === "wheelchair") turnBone(R, o, 1, rig.wheelchair[1], -g.wd / 2.9);
    else { const b = g.rider && !/Out|Sleep/.test(g.rider.pose) ? .55 : g.rider ? .15 : .28; g.bk = (g.bk ?? b) + (b - (g.bk ?? b)) * Math.min(1, 3 * dt); turnBone(R, o, 1, rig[g.model][1], g.bk * .62); if (g.rider?.drip) gl.draw("ivArm", o); if (!g.rider && g.model === "stretcher") gl.draw("sheetlump", o, false); }
    gl.draw(g.model, o);
  };
  const vehicle = (v) => {
    if (!vis(v.x, v.y, 60)) return; const r = rig[v.model], o = gl.row(1, 1, 0); if (o < 0) return; const on = v.vel > 4, jig = on ? .05 * sin(S.t * 23) : v.model === "car" ? 0 : .025 * sin(S.t * 31); writeRigid(R, o, v.x, v.y, jig, v.h, 1, 1, 1, 8);
    for (const i of [1, 2]) turnBone(R, o, i, r[i], -v.wd / 4); if (r[3]) { const e = v.open * v.open * (3 - 2 * v.open); turnBone(R, o, 3, r[3], 0, 0, 1.75 * e); turnBone(R, o, 4, r[4], 0, 0, -1.75 * e); if (e > .01) { const q = gl.row(v.alpha ?? 1, 1, 0); if (q >= 0) { R[q + 227] = 2; writeRigid(R, q, v.x, v.y, 0, v.h, 1, 1, 1, 2); gl.draw("cellule", q, false); } } const f = (k) => (v.siren ? ((S.t * 2.6 + k) % 1 < .5 ? 1.25 : .15) : .3); R[o + 228 + 5] = f(0); R[o + 228 + 6] = f(.5); }
    if (v.col) solid(o, v.col); gl.draw(v.model, o);
  };
  // Les portes : deux vantaux de verre, un seul pour les petites, qui rentrent dans le mur.
  const door = (d) => {
    const two = d.w > 13, w = d.w / (two ? 2 : 1), h = d.ax === "x" ? PI / 2 : 0, e = d.o * d.o * (3 - 2 * d.o), hex = d.lift ? "#B8C7D6" : d.glass ? "#BFEAF5" : "#FFD9A0";
    for (const s of two ? [-1, 1] : [1]) { const c = two ? s * (w / 2 + e * w * .93) : e * w * .93; thing(d.lift ? "slab" : d.glass ? "glasspane" : "slab", d.x + (d.ax === "x" ? c : 0), d.y + (d.ax === "x" ? 0 : c), L.FL, h, { hex, sx: w / 10 * .985, sy: .07, sz: .6, sh: false }); }
  };
  // Les écrans : les scopes des patients branchés, les postes tournés vers nous, la console du scanner.
  const mons = L.props.filter((q) => q.t === "monitor").map((q) => ({ x: q.a[0], y: q.a[1], pl: null })); for (const m of mons) m.pl = L.places.filter((q) => q.bed).sort((a, b) => Math.hypot(a.bed[0] - m.x, a.bed[1] - m.y) - Math.hypot(b.bed[0] - m.x, b.bed[1] - m.y))[0];
  const desks = L.props.filter((q) => q.t === "screen" && q.a[3] === "S").map((q) => ({ x: q.a[0], y: q.a[1] + .42, z: L.FL + q.a[2] * 10 + 1.65, ct: q.a[0] > 160 && q.a[0] < 172 && q.a[1] > 132 }));
  const screens = () => {
    for (const m of mons) {
      const p = m.pl.who; if (!vis(m.x, m.y) || !p || p.away || !(p.monitor || p.inBed && m.pl.kind === "uhcd")) continue; const flat = p.sg.out_ && !p.stable, v = p.vit, hr = flat ? 0 : Math.round(v.hr + 1.5 * sin(S.t * .3 + p.id));
      gl.screen(m.x, m.y + .8, L.FL + 12.0, 4.8, 3.6, 1, S.t, flat ? 0 : hr / 60, hr, flat ? 71 : Math.round(Math.min(100, v.spo2 + .4 * sin(S.t * .17 + p.id))));
    }
    for (const [i, d] of desks.entries()) if (vis(d.x, d.y)) gl.screen(d.x, d.y, d.z, 4.4, 2.6, d.ct ? 3 : 2, S.t, L.imaging.scan.on ? 1 : 0, 0, i * 3.7);
  };
  // L'imagerie : la table qui glisse dans l'anneau, l'anneau qui tourne, le tube qui se place et l'éclair du cliché.
  let tableX = 151, gant = 0, tube = 0;
  const machines = (dt) => {
    const sc = L.imaging.scan, on = sc.on, tx = on ? Math.max(141, Math.min(151, on.x)) : 151; tableX += (tx - tableX) * Math.min(1, 6 * dt); gant += dt * (on ? 9 : .6);
    if (vis(140, 162)) { thing("slab", tableX, 162, L.FL + 5.4, PI / 2, { hex: "#F7FAFC", sx: 2, sy: .46, sz: .2 }); const o = on ? gl.row(1, 1, L.FL) : -1; if (o >= 0) { writeRigid(R, o, 133.4, 162, L.FL + 9.8, PI / 2); turnBone(R, o, 0, [0, 0, 0], gant); R[o + 228] = on ? 1 : .25; gl.draw("gantry", o, false); } }
    const ra = L.imaging.radio.on; tube += ((ra ? 3.5 * sin(S.t * .6) : -2) - tube) * Math.min(1, 2 * dt); if (vis(107, 160)) { const o = thing("tubehead", 107.6, 160 + tube, L.FL + 17, PI / 2); if (o >= 0) R[o + 228] = ra && (S.t % 3.2) < .22 ? 1.6 : ra ? .7 : .3; }
  };
  // Les oiseaux, les plantes, le ballon du coin des enfants. Les arbres et le vent sont ceux de la ville.
  const birds = Array.from({ length: 5 }, (_, i) => ({ x: 30 + i * 55, y: L.Y1 + 14 + i % 2 * 4, z: 0, h: 1, st: "sol", t: 2 + i * 3, i }));
  const nature = (dt) => {
    const t = (gl.temps = S.t);
    for (const [i, q] of L.plants.entries()) if (vis(q.x, q.y)) { const o = thing("plant", q.x, q.y, L.FL, i, { nb: 2 }); if (o >= 0) turnBone(R, o, 1, rig.plant[1], .03 * sin(t * .9 + i), .03 * sin(t * .7 + i * 2)); }
    for (const b of birds) {
      b.t -= dt; if (b.st === "sol") { if (b.t < 0) { b.st = "vol"; b.T = 5 + 4 * Math.random(); b.t = b.T; b.x0 = b.x; b.y0 = b.y; b.x1 = 10 + 280 * Math.random(); b.y1 = Math.random() < .5 ? L.Y1 + 12 + 10 * Math.random() : -14 - 12 * Math.random(); b.h = Math.atan2(b.y1 - b.y0, b.x1 - b.x0); } }
      else { const u = 1 - Math.max(0, b.t) / b.T, e = u * u * (3 - 2 * u); b.x = b.x0 + (b.x1 - b.x0) * e; b.y = b.y0 + (b.y1 - b.y0) * e; b.z = 75 * sin(PI * u); if (b.t < 0) { b.st = "sol"; b.t = 4 + 9 * Math.random(); b.z = 0; } }
      if (!vis(b.x, b.y, 50)) continue; const fl = b.st === "vol", hop = fl ? 0 : Math.max(0, sin(t * 5 + b.i)) * (sin(t * .9 + b.i * 2) > .5 ? .8 : 0), o = thing("bird", b.x, b.y, floorZ(b.x, b.y) + b.z + hop, b.h, { sx: 1.5, nb: 3 }); if (o < 0) break;
      const w = fl ? sin(t * 17 + b.i) * .9 : 1.25; turnBone(R, o, 1, rig.bird[1], 0, -w, 0, fl ? 1.5 : .8); turnBone(R, o, 2, rig.bird[2], 0, w, 0, fl ? 1.5 : .8);
    }
    const o = thing("balloon", 80, 141, L.FL, 1, { nb: 2, hex: "#F4796B" }); if (o >= 0) turnBone(R, o, 1, rig.balloon[1], .12 * sin(t * .9), .1 * sin(t * .7 + 1));
    thing("cart", 105, 54.6, L.FL, PI, { hex: "#5BB7E5" }); thing("cart", 169.5, 54.6, L.FL, PI, { hex: "#8FCF7A" }); thing("stool", 176, 100, L.FL, 0, { hex: "#FF9F5A" });
  };
  const NIGHT = [[0, .66, .72, .98], [5, .68, .74, .98], [7, 1, .93, .88], [9, 1, 1, 1], [17.5, 1, 1, 1], [19.5, 1, .9, .84], [21.5, .74, .76, .98], [24, .66, .72, .98]];
  const light = () => { const h = (S.clock % 1440) / 60; for (let i = 1; i < NIGHT.length; i++) if (h <= NIGHT[i][0]) { const a = NIGHT[i - 1], b = NIGHT[i], u = (h - a[0]) / (b[0] - a[0]); return [1, 2, 3].map((j) => a[j] + (b[j] - a[j]) * u); } return WHITE; };
  // Le soir, les réverbères de la rue et du parking.
  const lampes = (k) => { if (k < .02) return; for (const [x, y, h, crosse] of VILLE.lampes) if (vis(x, y, 40)) { const px = x + Math.cos(h) * 7 * crosse, py = y + sin(h) * 7 * crosse, z = Math.max(.05, VILLE.haut(px, py)) + .1, r = crosse ? 28 : 19, c = [.52, .37, .15].map((v) => v * k); gl.pool(px, py, z, r, r, 0, c); gl.pool(px, py, z, r * .42, r * .42, 0, c.map((v) => v * .5)); } };
  const draw = (dt) => {
    gl.begin(); for (const a of S.folk) person(a, dt); for (const c of S.carts) cartOf(c, dt); for (const v of S.vehs) vehicle(v); for (const a of S.folk) if (a.bucket) a.bucket.h = a.h + PI;
    for (const q of S.props) if (q.on && vis(q.x, q.y)) thing(q.model, q.x, q.y, L.FL, q.h); for (const d of L.doors) if (vis(d.x, d.y)) door(d); machines(dt); screens(); nature(dt); const jour = light(); lampes(Math.min(1, (1 - jour[0]) / .34));
    gl.render([W, H], { k: cam.k, ox: cam.cx - cam.x * cam.k, oy: cam.cy - cam.y * cam.k }, jour); overlay();
  };

  /* ---------- Les repères, par-dessus : gravité, étiquettes des salles, ce que l'on dit ---------- */
  const COL = ["", "#22C55E", "#FACC15", "#FB923C", "#EF4444"], INK = "#0A1628";
  const pill = (x, y, w, h, r) => { g2.beginPath(); g2.roundRect(x, y, w, h, r); };
  const bubble = (a, x, y) => {
    const b = a.bubble, u = S.t < b.until ? Math.min(1, (b.until - S.t) / .25) : 0; if (u <= 0) return; b.a = Math.min(1, (b.a || 0) + .12); const f = b.a * u, z = b.kind === "z", px = Math.max(10, Math.min(14, 8.5 + cam.k * .9)); g2.globalAlpha = f;
    if (z) { g2.font = `700 ${px + 2}px "Space Grotesk",sans-serif`; g2.fillStyle = "#5B7FD6"; g2.strokeStyle = "#fff"; g2.lineWidth = 3; for (let i = 0; i < 3; i++) { const k = (S.t * .5 + i / 3) % 1; g2.globalAlpha = f * sin(PI * k); g2.strokeText("z", x + 6 + 9 * k, y - 2 - 20 * k); g2.fillText("z", x + 6 + 9 * k, y - 2 - 20 * k); } g2.globalAlpha = 1; return; }
    g2.font = `600 ${px}px Inter,sans-serif`; const w = g2.measureText(b.text).width + 16, h = px + 11, s = .7 + .3 * b.a, call = b.kind === "call", bx = Math.max(4, Math.min(W - w - 4, x - w / 2)) , by = y - h - 9;
    g2.save(); g2.translate(x, y); g2.scale(s, s); g2.translate(-x, -y); g2.fillStyle = call ? "#0891B2" : b.kind === "bad" ? "#EF4444" : b.kind === "good" ? "#16A34A" : "#fff"; g2.strokeStyle = b.kind ? "#fff" : INK; g2.lineWidth = 1.5; pill(bx, by, w, h, h / 2); g2.fill(); g2.stroke(); g2.beginPath(); g2.moveTo(x - 4, by + h - .5); g2.lineTo(x, by + h + 6); g2.lineTo(x + 4, by + h - .5); g2.fill(); g2.fillStyle = b.kind ? "#fff" : INK; g2.textAlign = "center"; g2.textBaseline = "middle"; g2.fillText(b.text, bx + w / 2, by + h / 2 + .5); g2.restore(); g2.globalAlpha = 1;
  };
  const overlay = () => {
    const d = ov.width / W; g2.setTransform(d, 0, 0, d, 0, 0); g2.clearRect(0, 0, W, H); g2.lineJoin = "round"; g2.textAlign = "center"; g2.textBaseline = "middle";
    // Les enseignes des salles.
    const fs = Math.max(8.5, Math.min(12, 5.4 + cam.k * 1.35)); if (cam.k > 1.7) { g2.font = `700 ${fs}px "Space Grotesk",sans-serif`; try { g2.letterSpacing = ".04em"; } catch {} for (const [x, y, s, c] of L.labels) { const [sx, sy] = toScreen(x, y, L.FL + 9.5); if (sx < -60 || sx > W + 60 || sy < -10 || sy > H + 10) continue; const w = g2.measureText(s).width + 12; g2.fillStyle = c; pill(sx - w / 2, sy - fs * .8, w, fs * 1.6, 3); g2.fill(); g2.fillStyle = "#fff"; g2.fillText(s, sx, sy + .5); } try { g2.letterSpacing = "0px"; } catch {} }
    const called = S.calling; if (called) { const [x, y] = toScreen(50, 105, 19); g2.font = `700 ${fs}px "Space Grotesk",sans-serif`; const w = g2.measureText(called).width + 16; g2.fillStyle = "#24304A"; pill(x - w / 2, y - fs, w, fs * 2, 5); g2.fill(); g2.fillStyle = "#6CE0F5"; g2.fillText(called, x, y + .5); }
    // Qui est touché ou survolé.
    const cur = sel || hov; if (cur && !cur.dead && !cur.hidden) { const [x, y] = toScreen(cur.x, cur.y, floorZ(cur.x, cur.y)); g2.strokeStyle = "#0891B2"; g2.lineWidth = 2; g2.beginPath(); g2.ellipse(x, y, 4.6 * cam.k, 2.6 * cam.k, 0, 0, 7); g2.stroke(); }
    const r = Math.max(3, Math.min(6.5, 1.25 * cam.k)), list = S.folk.filter((a) => !a.hidden && !a.off).sort((a, b) => a.x + a.y - b.x - b.y);
    for (const a of list) {
      const b = a.body, al = Math.max(0, Math.min(1, alphaOf(a))); if (al < .05) continue; const [x, y0] = toScreen(b.hx ?? a.x, b.hy ?? a.y, b.hz ?? 14); let y = y0 - r - 3; g2.globalAlpha = al; const prog = a.prog && S.clock < a.prog.c + a.prog.m ? (S.clock - a.prog.c) / a.prog.m : null;
      if (a.pt && a.grav && a.st !== "out" && a.st !== "psa" && a.st !== "getup") {
        const p = a.long ? 1 + .16 * sin(S.t * 5) : 1; if (a.long) { g2.fillStyle = "rgba(239,68,68,.22)"; g2.beginPath(); g2.arc(x, y - r, r * 1.9 * p, 0, 7); g2.fill(); }
        g2.fillStyle = COL[a.grav]; g2.strokeStyle = "#fff"; g2.lineWidth = 1.6; g2.beginPath(); g2.arc(x, y - r, r * p, Math.PI * .75, Math.PI * .25); g2.lineTo(x, y + r * .55); g2.closePath(); g2.stroke(); g2.fill();
        if (prog != null) { g2.strokeStyle = "rgba(255,255,255,.95)"; g2.lineWidth = 4.4; g2.beginPath(); g2.arc(x, y - r, r + 3.6, 0, 7); g2.stroke(); g2.strokeStyle = "#0891B2"; g2.lineWidth = 2.6; g2.beginPath(); g2.arc(x, y - r, r + 3.6, -PI / 2, -PI / 2 + 2 * PI * prog); g2.stroke(); } y -= r * 2 + 3;
      }
      g2.globalAlpha = 1; if (a.bubble && (cam.k > 2.1 || a.bubble.kind)) bubble(a, x, y); g2.textAlign = "center"; g2.textBaseline = "middle";
    }
    g2.globalAlpha = 1;
  };

  /* ---------- Pouls ----------
     Régulièrement, Pouls rejoue les douze heures qui viennent à partir de l'état du service, avec l'équipe prévue puis avec
     chaque renfort ou retrait possible, et propose le meilleur. Une fois appliqué, il compare ce qu'il avait prévu sans le
     changement à l'attente vraiment mesurée. */
  let adv = null, nextAdv = 0, thinking = null; const { fmt, hm } = S, NAME = { doc: ["médecin", "médecins"], ide: ["infirmière", "infirmières"], iao: ["infirmière d'accueil", "infirmières d'accueil"], br: ["brancardier", "brancardiers"], uhcd: ["UHCD", "UHCD"] };
  const hh = (h) => { h = ((h % 24) + 24) % 24; return h ? `${h} h` : "minuit"; };
  const think = () => { thinking = prepare({ now: S.clock, sched: S.sched, init: S.snapshot(), events: S.known() }); card(); };
  const thinkStep = () => {
    // Six essais par image, moins si l'image est déjà longue.
    if (!thinking) return; const f = performance.now() + 8; let fini = false; for (let k = 0; k < 6 && !fini && (!k || performance.now() < f); k++) fini = thinking.step(1); if (!fini) return; const r = thinking.result(); thinking = null;
    adv = r.best ? { ...r.best, st: "show", a: r.best.start * 60, b: (r.best.start + r.best.len) * 60, at: S.clock } : { st: "ok", base: r.base, psa: r.psa, until: S.clock + 90 }; card(); team();
  };
  const pouls = () => {
    const c = S.clock; if (!adv && !thinking && c >= nextAdv) think(); else if (adv?.st === "show" && c > Math.max(adv.at + 120, adv.a + 30)) { adv = null; team(); } else if (adv?.st === "ok" && c > adv.until) { adv = null; nextAdv = c; }
    else if (adv?.st === "applied" && c > adv.b + 60) { adv.st = "done"; adv.until = c + 120; card(); } else if (adv?.st === "done" && c > adv.until) { adv = null; nextAdv = c; team(); }
  };
  const measured = () => { let s = 0, c = 0; for (const e of S.log) if (e.c0 >= adv.a && e.c0 < adv.b + 60) { s += e.psa ? P.PSA : e.w; c++; } for (const p of S.folk) if (p.pt && !p.seen && p.st !== "psa" && p.c0 >= adv.a && p.c0 < adv.b + 60) { s += S.clock - p.c0; c++; } return c >= 3 ? s / c : null; };

  /* ---------- Les panneaux ---------- */
  const clockEl = $(".clock b"), dowEl = $(".clock small"), kpiEl = $(".kpi"), qEl = $(".q"), psaEl = $(".psa"), avalEl = $(".aval"), costEl = $(".cost b"), pc = $(".pouls"), [pst, pmsg, pwhat, pnum, pgo, pno] = [".pst", ".pmsg", ".pwhat", ".pnum", ".go", ".no"].map((s) => pc.querySelector(s));
  const roles = Object.fromEntries(ROLES.map((r) => { const b = $(`.role[data-r="${r}"]`), day = b.querySelector(".day"); for (let h = 0; h < 24; h++) day.appendChild(document.createElement("i")); return [r, { box: b, n: b.querySelector("b"), cells: [...day.children] }]; }));
  const shown = {}, put = (key, e, v) => { if (e && shown[key] !== v) { shown[key] = v; e.textContent = v; } };
  const team = () => {
    const h = hourOf(S.clock), win = adv && (adv.st === "show" || adv.st === "applied") ? adv : null, sched = S.sched; let cost = 0;
    for (const r of ROLES) {
      const q = roles[r], u = r === "uhcd"; put("n" + r, q.n, String(u ? sched.uhcd[h] * P.UHCD : sched[r][h])); q.box.classList.toggle("off", u && !sched.uhcd[h]);
      q.cells.forEach((c, i) => { const n = sched[r][i], inWin = win && win.role === r && [...Array(win.len)].some((_, j) => (win.start + j) % 24 === i); c.style.setProperty("--n", (n + (inWin && win.st === "show" ? win.d : 0)) * (u ? 3 : 1)); c.className = (i === h ? "now " : "") + (inWin ? (win.st === "show" ? "pv" : "ap") : ""); });
      q.box.classList.toggle("hint", !!(win && win.st === "show" && win.role === r)); if (!u) cost += sched[r].reduce((s, n) => s + n, 0);
    }
    put("cost", costEl, `${cost} h`);
  };
  const what = (a) => (a.role === "uhcd" ? `${a.d > 0 ? "Ouvrir" : "Fermer"} l'UHCD de ${hh(a.start)} à ${hh(a.start + a.len)}` : `${a.d > 0 ? "+" : "−"} 1 ${NAME[a.role][0]} de ${hh(a.start)} à ${hh(a.start + a.len)}`);
  const why = { doc: "les médecins : trop de patients attendent un premier examen", ide: "les infirmières de box : bilans et ECG prennent du retard", iao: "l'accueil : la file s'allonge avant le tri", br: "les brancardiers : examens et montées à l'étage attendent", uhcd: "les box, occupés par des patients qui attendent un lit d'étage" };
  const card = () => {
    let s = "", m = "", w = "", num = "", act = false;
    if (thinking && !adv) { s = "Analyse"; m = "Pouls rejoue les 12 prochaines heures…"; } else if (!adv) m = "Pouls surveille le service."; else if (adv.st === "ok") { s = "Rien à changer"; m = `L'équipe prévue tient. Attente prévue : ${fmt(adv.base)}.`; }
    else {
      w = what(adv);
      if (adv.st === "show") {
        s = adv.d > 0 ? "Blocage prévu" : "Économie possible"; const ps = adv.psaB - adv.psaC >= .5 ? ` et ${Math.round(adv.psaB)} départ${Math.round(adv.psaB) > 1 ? "s" : ""} sans soins` : "", span = `de ${hh(adv.start)} à ${hh(adv.start + adv.len)}`;
        m = adv.d > 0 ? `Goulot : ${why[adv.role].replace(/ : (.)/, (_, c) => ". " + c.toUpperCase())}. Sans changement, ${fmt(adv.baseW)} d'attente ${span}${ps}.` : adv.role === "uhcd" ? `L'UHCD restera vide ${span}.` : `Les ${NAME[adv.role][1]} auront peu à faire ${span}.`;
        num = adv.d > 0 ? `−${Math.round(adv.gain)} min d'attente` : adv.gain < -.5 ? `+${Math.round(-adv.gain)} min, −${adv.len} h payées` : `−${adv.len} h de travail`; act = true;
      } else { const got = measured(); s = adv.st === "done" ? "Résultat" : "Appliqué"; m = `Prévu : ${fmt(adv.baseW)} sans, ${fmt(adv.candW)} avec.`; num = got == null ? "Mesure en cours" : `${adv.st === "done" ? "Mesuré" : "Mesuré pour l'instant"} : ${fmt(got)}`; }
    }
    put("pst", pst, s); put("pmsg", pmsg, m); put("pwhat", pwhat, w); put("pnum", pnum, num); pc.classList.toggle("act", act); pc.classList.toggle("on", !!adv && adv.st !== "ok");
  };
  // Les annonces, une à la fois.
  const toastEl = $(".toast"); let toastT = 0;
  const toastTick = (dt) => { if ((toastT -= dt) > 0) return; if (!toasts.length) { toastEl.classList.remove("on"); return; } const { msg, kind } = toasts.shift(); toastEl.textContent = msg; toastEl.className = "hud toast on " + (kind || ""); toastT = kind === "ev" ? 7 : 4.5; };
  // Le bilan de 8 h.
  const repEl = $(".rep"); let repT = 0;
  const report = () => {
    const d = S.newDay(); if (!d.arr) return;
    const rows = [["Patients arrivés", String(d.arr)], ["Attente moyenne avant médecin", d.seen ? fmt(d.w / d.seen) : "aucune"], ["Partis sans soins", String(d.psa)], ["Réorientés vers la ville", String(d.reo)], ["Aggravés en salle d'attente", String(d.late)], ["Hospitalisés", `${d.hosp}${d.uhcd ? ` (dont ${d.uhcd} passés par l'UHCD)` : ""}`], ["Heure la plus dure", `${hh(d.worstH)} · ${fmt(d.worst)}`]];
    repEl.querySelector(".rh").textContent = `Bilan, de ${hm(d.from)} à 08:00`; repEl.querySelector(".rb").replaceChildren(...rows.map(([a, b]) => { const r = document.createElement("p"), x = document.createElement("span"), y = document.createElement("b"); x.textContent = a; y.textContent = b; r.append(x, y); return r; })); repEl.classList.add("on"); repT = 14;
  };
  repEl.querySelector("button").addEventListener("click", () => repEl.classList.remove("on"));
  // La fiche : on touche quelqu'un, on sait qui il est, ce qu'il fait et pourquoi il est là.
  const pcEl = $(".pcard"), cap = (s) => s[0].toUpperCase() + s.slice(1), JOB = { doc: "Médecin", ide: "Infirmi|er|ère", iao: "Infirmi|er|ère d'accueil", as: "Aide-soignant||e", br: "Brancardi|er|ère", adm: "Agent d'accueil", manip: "Manipulat|eur|rice radio", lab: "Technicien||ne de laboratoire", ash: "Agent d'entretien", guard: "Agent de sécurité", sp: "Pompi|er|ère", amb: "Ambulanci|er|ère", smur: "SMUR" };
  const job = (a) => { const m = JOB[a.role].match(/^(.*?)\|(.*?)\|(\S*)(.*)$/); return m ? m[1] + (a.f ? m[3] : m[2]) + m[4] : JOB[a.role]; };
  const step = (p) => { const wt = fmt(S.clock - p.c0); if (p.docOn?.near) return p.examined ? "le médecin lui explique ses résultats" : "se fait examiner par le médecin"; if (p.ideOn?.near) return p.careOn ? "reçoit ses soins" : "se fait installer : constantes, prise de sang"; if (p.st === "tri") return "au tri, avec l'infirmière d'accueil"; if (p.st === "wait" && !p.fetch) return `${p.doing}, depuis ${wt}`; if (p.waitAval) return `attend un lit d'étage depuis ${fmt(S.clock - p.avalT)}, sa place reste prise`; return p.doing; };
  const pcard = () => {
    const p = sel || hov; if (!p || p.dead) { if (sel?.dead) sel = null; if (shown.pc !== "") { shown.pc = ""; pcEl.classList.remove("on"); } return; } let html;
    if (p.pt) {
      const i = p.info, D = DETAIL[i.motif], ex = [[D[0] || "Bilan", i.bio, p.labAt != null && p.labAt <= S.clock], ["ECG", i.ecg, p.ideDone], [D[1] ? "Radio : " + D[1].toLowerCase() : "Radio", i.radio, p.shots?.radio <= S.clock], [D[2] || "Scanner", i.scan, p.shots?.scan <= S.clock], ["Avis spécialisé", i.avis && p.examined, p.avisAt <= S.clock]].filter((e) => e[1] && p.grav && (p.examined || e[0] === "ECG" || (p.ideDone && e[0] === (D[0] || "Bilan")))), m = p.meas, bad = (c) => (c ? ` class="x"` : ""), kid = i.age < 16;
      html = `<b>${cap(S.who(p))}, ${i.age} an${i.age > 1 ? "s" : ""}</b><span class="g g${p.grav}">${p.grav ? "Tri " + triLevel(i) : "Non trié"}</span><p class="mo">${p.grav ? MOTIFS[i.motif][0] : "Motif à préciser au tri"}</p><p class="sp">${cap(step(p) || "")}${p.inBed && p.place ? ` · ${p.place.name}` : ""}</p>${m && p.st !== "out" ? `<div class="cst"><span${bad(!kid && (m.hr > 110 || m.hr <= 50))}><small>FC</small>${p.sg.out_ && !p.stable ? 0 : m.hr}</span><span${bad(!kid && (m.sbp <= 100 || m.sbp >= 180))}><small>TA</small>${m.sbp}/${m.dbp}</span><span${bad(m.spo2 < 94)}><small>SpO₂</small>${m.spo2} %</span><span${bad(!kid && (m.rr > 20 || m.rr < 9))}><small>FR</small>${m.rr}</span><span${bad(m.temp > 38 || m.temp <= 35)}><small>T°</small>${m.temp.toFixed(1).replace(".", ",")}</span><span${bad(m.pain >= 7)}><small>Douleur</small>${m.pain}/10</span></div><p class="nw">${m.gcs < 15 ? `Conscience : <b class="x">${m.gcs}/15</b> · ` : ""}${m.news != null ? `Score d'alerte NEWS2 : <b${bad(m.news >= 5)}>${m.news}</b>` : "Enfant : normes selon l'âge"} · ${p.monitor && p.inBed ? "scope, en direct" : "relevé à " + hm(m.c)}</p>` : ""}${p.meds.length ? `<p class="tt">${p.meds.join(" · ")}</p>` : ""}${p.done && p.examined ? `<p class="dx">${D[i.hosp ? 5 : 4]}</p>` : ""}${ex.length ? `<p class="ex">${ex.map(([n, , d]) => `<i class="${d ? "ok" : ""}">${n}</i>`).join("")}</p>` : ""}<p class="ar">Arrivé${i.f ? "e" : ""} à ${hm(p.c0)}${p.seen ? "" : ` · ${fmt(S.clock - p.c0)}`}</p>`;
    } else html = `<b>${p.role ? job(p) : p.isComp ? "Accompagnant" + (p.f ? "e" : "") : "Passant" + (p.f ? "e" : "")}</b><p class="sp">${cap(p.doing || "")}</p>`;
    if (shown.pc !== html) { shown.pc = html; pcEl.innerHTML = html; pcEl.classList.add("on"); }
  };
  const hud = (force) => {
    put("clock", clockEl, hm(Math.floor(S.clock)) + (S.rate < .05 ? ":" + String(Math.floor(S.clock * 60 % 60)).padStart(2, "0") : "")); put("dow", dowEl, DAYS[S.day]); put("kpi", kpiEl, fmt(S.waitAvg)); put("q", qEl, String(S.folk.reduce((n, p) => n + (p.pt && !p.seen && p.st !== "psa" ? 1 : 0), 0))); put("psa", psaEl, String(S.ds.psa)); psaEl.classList.toggle("bad", S.ds.psa > 0);
    const n = S.avalQ.length; put("aval", avalEl, n ? `${n} en attente` : `${S.aval} libre${S.aval > 1 ? "s" : ""}`); avalEl.classList.toggle("bad", n > 0); const h = hourOf(S.clock); if (force || shown.h !== h) { shown.h = h; team(); } if (adv && adv.st !== "show") card(); pcard();
  };
  pgo.addEventListener("click", () => { if (adv?.st !== "show") return; const s = S.sched[adv.role]; for (let j = 0; j < adv.len; j++) { const h = (adv.start + j) % 24; s[h] = Math.max(P.MIN_STAFF[adv.role], Math.min(P.MAX_STAFF[adv.role], s[h] + adv.d)); } adv.st = "applied"; card(); team(); });
  pno.addEventListener("click", () => { adv = null; nextAdv = S.clock + 120; card(); team(); });
  for (const r of ROLES) for (const b of roles[r].box.querySelectorAll("button")) b.addEventListener("click", () => { const d = b.classList.contains("p") ? 1 : -1; S.sched[r] = S.sched[r].map((n) => Math.max(P.MIN_STAFF[r], Math.min(P.MAX_STAFF[r], n + d))); if (r === "uhcd") S.serveAval(); if (adv && (adv.st === "show" || adv.st === "ok")) { adv = null; nextAdv = S.clock + 10; } thinking = null; card(); team(); });
  // "r" : le temps réel, une seconde pour une seconde. Sinon 12, 36 ou 96 fois plus vite.
  const setSpeed = (s) => { speed = s === "r" ? 1 : s; if (s) S.rate = s === "r" ? RATE.real : RATE.fast; for (const o of app.querySelectorAll(".spd button")) o.classList.toggle("on", o.dataset.s === String(s)); app.classList.toggle("paused", !s); };
  for (const b of app.querySelectorAll(".spd button")) b.addEventListener("click", () => setSpeed(b.dataset.s === "r" ? "r" : +b.dataset.s));
  for (const b of app.querySelectorAll(".zm button")) b.addEventListener("click", () => zoomAt(cam.cx, cam.cy, cam.k * (b.dataset.z === "+" ? 1.35 : 1 / 1.35)));

  /* ---------- Toucher le plan : glisser, pincer, Ctrl + molette, toucher quelqu'un (la caméra le suit) ---------- */
  const pts = new Map(), rel = (e) => { const r = plan.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; }; let drag = null;
  const nearest = (sx, sy, m) => { let best = null, bd = m; for (const a of S.folk) { if (a.hidden || a.off) continue; const b = a.body, [hx, hy] = toScreen(b.hx ?? a.x, b.hy ?? a.y, b.hz ?? 14), [x, y] = toScreen(a.x, a.y, floorZ(a.x, a.y)), q = Math.max(0, Math.min(1, ((sx - x) * (hx - x) + (sy - y) * (hy - y)) / ((hx - x) ** 2 + (hy - y) ** 2 || 1))), d = Math.hypot(x + (hx - x) * q - sx, y + (hy - y) * q - sy); if (d < bd) { bd = d; best = a; } } return best; };
  const begin = (moved = 0) => { const ps = [...pts.values()]; drag = { moved, x: cam.x, y: cam.y, k: cam.k, p0: ps.map((q) => [...q]) }; if (ps.length === 2) { drag.d0 = Math.hypot(ps[0][0] - ps[1][0], ps[0][1] - ps[1][1]); drag.m0 = [(ps[0][0] + ps[1][0]) / 2, (ps[0][1] + ps[1][1]) / 2]; drag.moved = 99; } };
  plan.addEventListener("pointerdown", (e) => { plan.setPointerCapture(e.pointerId); pts.set(e.pointerId, rel(e)); begin(); plan.classList.add("drag"); });
  plan.addEventListener("pointermove", (e) => {
    if (!pts.has(e.pointerId)) { if (e.pointerType === "mouse" && !sel) { const h = nearest(...rel(e), 14); if (h !== hov) { hov = h; pcard(); } plan.classList.toggle("pick", !!h); } return; }
    pts.set(e.pointerId, rel(e)); const ps = [...pts.values()];
    if (ps.length === 1 && drag.p0.length === 1) { const dx = ps[0][0] - drag.p0[0][0], dy = ps[0][1] - drag.p0[0][1]; drag.moved = Math.max(drag.moved, Math.hypot(dx, dy)); if (drag.moved > 5) { cam.x = drag.x - dx / cam.k; cam.y = drag.y - dy / cam.k; cam.user = true; cam.follow = false; clamp(); } }
    else if (ps.length === 2 && drag.d0) { const d = Math.hypot(ps[0][0] - ps[1][0], ps[0][1] - ps[1][1]), m = [(ps[0][0] + ps[1][0]) / 2, (ps[0][1] + ps[1][1]) / 2], k = Math.max(kMin, Math.min(13, drag.k * d / drag.d0)); cam.k = k; cam.x = drag.x + (drag.m0[0] - cam.cx) / drag.k - (m[0] - cam.cx) / k; cam.y = drag.y + (drag.m0[1] - cam.cy) / drag.k - (m[1] - cam.cy) / k; cam.user = true; cam.follow = false; clamp(); }
  });
  const up = (e) => { if (!pts.delete(e.pointerId)) return; if (pts.size) return begin(99); plan.classList.remove("drag"); if (drag?.moved <= 5 && e.type === "pointerup") { const p = nearest(...rel(e), e.pointerType === "mouse" ? 16 : 26); sel = p && p !== sel ? p : null; cam.follow = !!sel; hov = null; pcard(); } drag = null; };
  plan.addEventListener("pointerup", up); plan.addEventListener("pointercancel", up); plan.addEventListener("pointerleave", (e) => { if (e.pointerType === "mouse" && hov) { hov = null; pcard(); } });
  plan.addEventListener("wheel", (e) => { if (!e.ctrlKey && !e.metaKey) return; e.preventDefault(); zoomAt(...rel(e), cam.k * Math.exp(-e.deltaY * .0025)); }, { passive: false });

  /* ---------- La boucle ---------- */
  const tick = (dt) => { if (S.tick(dt)) report(); };
  const advance = (dt) => { const s = dt * speed, n = Math.max(1, Math.ceil(s / .034)); if (s > 0) for (let i = 0; i < n; i++) tick(s / n); if (speed) pouls(); return s; };
  const follow = (dt) => { if (!cam.follow || !sel || sel.dead || drag) return; const [u, v] = iso(sel.x, sel.y, 8), k = 1 - Math.exp(-3 * dt); cam.x += (u - cam.x) * k; cam.y += (v - cam.y) * k; cam.user = true; clamp(); };
  resize(); setSpeed(speed); draw(0); hud(true); card(); requestAnimationFrame(() => { plan.classList.add("ready"); plan.removeAttribute("aria-busy"); A.finir(); }); new ResizeObserver(resize).observe(plan);
  new IntersectionObserver(([e]) => (seen = e.isIntersecting)).observe(plan);
  let last = performance.now(), hudT = 0; const manual = params.has("manual");
  const frame = (now) => { requestAnimationFrame(frame); const dt = Math.max(0, Math.min(.05, (now - last) / 1000)); const ms = now - last; last = now; if (!seen || manual) return; pace(ms); const s = advance(dt); thinkStep(); follow(dt); draw(s); if (!A.finie) A.suivre(cam); toastTick(dt); if ((repT -= dt) < 0) repEl.classList.remove("on"); if ((hudT += dt) > .12) { hudT = 0; hud(); } };
  requestAnimationFrame(frame);
  // De quoi essayer depuis la console, ou depuis un test sans écran.
  window.__sim = { S, L, cam, draw, hud, thinkStep, get adv() { return adv; }, set speed(v) { setSpeed(v); }, run: (s, dt = 1 / 30) => { for (let i = 0; i < s / dt; i++) { tick(dt); if (i > s / dt - 40) draw(dt); } draw(0); hud(true); }, step: (dt) => { tick(dt); draw(dt); }, look: (x, y, k) => { [cam.x, cam.y] = iso(x, y, 4); cam.k = k; cam.user = true; clamp(); draw(0); }, select: (a) => { sel = a; pcard(); } };
}
