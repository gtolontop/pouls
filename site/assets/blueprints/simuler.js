// Blueprint « Simuler » : un petit service d'urgences vu en boîte ouverte. Les patients entrent,
// attendent au triage, suivent le couloir jusqu'à un box puis sortent. Un cadran au sol marque le
// temps qui passe. Tous les points viennent de iso() ; les pièces se déplacent avec shift().
import { createIso, fit, depthSort } from "/assets/iso.js";

const NS = "http://www.w3.org/2000/svg";
const WIDTH = 360;

/* ---------- Plan, en unités monde ---------- */
const W = 150; // long côté, le long de x
const D = 110;
const T = 3; // épaisseur des murs
const H = 10; // hauteur des murs
const DOORS = [26, 75, 124]; // axe des portes des trois boxes
const LANE_IN = 55; // file du couloir vers les boxes
const LANE_OUT = 64; // file du couloir vers la sortie
const ENTRY_X = 22;
const QUEUE_Y = 92;
const START = [ENTRY_X, 122];
const END = [168, LANE_OUT];
const PATIENT = { radius: 3.2, h: 8 };
const CLOCK = { x: 112, y: 84, r: 11 };

const wall = (x, y, w, d) => ({ x, y, z: 0, w, d, h: H });
const WALLS = [
  wall(0, 0, W, T), // fond
  wall(0, T, T, D - T), // pignon gauche
  wall(T, D - T, 14 - T, T), // façade, à gauche de l'entrée
  wall(30, D - T, W - 30, T), // façade, à droite de l'entrée
  wall(W - T, T, T, 56 - T), // pignon droit, avant la sortie
  wall(W - T, 72, T, D - T - 72), // pignon droit, après la sortie
  wall(49, T, T, 45 - T), // cloisons entre boxes
  wall(98, T, T, 45 - T),
  wall(T, 45, 19 - T, T), // devant des boxes, percé de trois portes
  wall(33, 45, 35, T),
  wall(82, 45, 35, T),
  wall(131, 45, W - T - 131, T),
];
const FLOOR = { x: 0, y: 0, z: -2, w: W, d: D, h: 2 };
const BEDS = DOORS.map((x) => ({ x: x - 19, y: 8, z: 0, w: 12, d: 26, h: 4 }));
const DESK = { x: 46, y: 78, z: 0, w: 18, d: 8, h: 6 };
const STAFF = { x: 55, y: 73, z: 0, ...PATIENT };

/* ---------- Parcours d'un patient, fonction pure du temps ---------- */
const SPEED = 24; // unités par seconde
const SPAWN = 3; // un patient toutes les 3 s
const STAY = [4.5, 4.5, 4.5]; // durée du soin, par box ; réglée pour que personne ne se croise
const WAIT = [3.2, 6]; // départ de la file, puis du triage
const FADE = 0.3;

function route(k) {
  const steps = [];
  let t = 0;
  let p = START;
  const walk = (to) => {
    const length = Math.abs(to[0] - p[0]) + Math.abs(to[1] - p[1]);
    steps.push({ t0: t, t1: t + length / SPEED, a: p, b: to });
    t += length / SPEED;
    p = to;
  };
  const x = DOORS[k];
  walk([ENTRY_X, QUEUE_Y]);
  walk([38, QUEUE_Y]); // deuxième place de la file
  t = Math.max(t, WAIT[0]);
  walk([55, QUEUE_Y]); // devant le bureau de triage
  t = Math.max(t, WAIT[1]);
  walk([68, QUEUE_Y]);
  walk([68, LANE_IN]);
  walk([x, LANE_IN]);
  walk([x, 24]);
  t += STAY[k];
  walk([x, LANE_OUT]);
  walk(END);
  return { steps, life: t };
}
const ROUTES = DOORS.map((_, k) => route(k));
const MAX_LIFE = Math.max(...ROUTES.map((r) => r.life));
const POOL = Math.ceil(MAX_LIFE / SPAWN) + 1;

function locate({ steps, life }, age) {
  let at = steps[steps.length - 1].b;
  for (const s of steps) {
    if (age < s.t0) {
      at = s.a;
      break;
    }
    if (age <= s.t1) {
      const f = (age - s.t0) / (s.t1 - s.t0 || 1);
      at = [s.a[0] + (s.b[0] - s.a[0]) * f, s.a[1] + (s.b[1] - s.a[1]) * f];
      break;
    }
  }
  const opacity = Math.max(0, Math.min(1, age / FADE, (life - age) / FADE));
  return { x: at[0], y: at[1], opacity };
}

/* ---------- Style, limité à la racine .bp-simuler ---------- */
const mix = (token, pct) => `color-mix(in srgb, var(${token}) ${pct}%, var(--iso-surface))`;
const CSS = `
.bp-simuler{--iso-surface:#FFFFFF;--iso-ink:#0A1628;--iso-accent:#0891B2;
--bp-top:var(--iso-surface);--bp-left:${mix("--iso-ink", 3)};--bp-right:${mix("--iso-ink", 7)};
--bp-edge:${mix("--iso-ink", 32)};--bp-etch:${mix("--iso-ink", 16)};
display:block;max-width:100%;height:auto;overflow:visible}
.bp-simuler path{fill:none;stroke:none;stroke-width:1;stroke-linejoin:round;stroke-linecap:round}
.bp-simuler .top{fill:var(--bp-top);stroke:var(--bp-edge)}
.bp-simuler .cap{fill:var(--bp-top)}
.bp-simuler .left{fill:var(--bp-left)}
.bp-simuler .right{fill:var(--bp-right)}
.bp-simuler .floor{fill:var(--bp-left);stroke:var(--bp-edge)}
.bp-simuler .edge{stroke:var(--bp-edge)}
.bp-simuler .etch{stroke:var(--bp-etch)}
.bp-simuler .dial{fill:var(--bp-top);stroke:var(--bp-edge)}
.bp-simuler .hand{stroke:var(--iso-accent)}
.bp-simuler .hub{fill:var(--iso-accent)}
.bp-simuler .patient .top{fill:${mix("--iso-accent", 8)};stroke:var(--iso-accent)}
.bp-simuler .patient .left{fill:${mix("--iso-accent", 16)}}
.bp-simuler .patient .right{fill:${mix("--iso-accent", 26)}}
.bp-simuler .patient .edge{stroke:var(--iso-accent)}
`;

export function mount(el) {
  const frame = fit(
    [
      { ...FLOOR, h: H + 2 },
      { x: START[0] - PATIENT.radius, y: D, z: 0, w: 2 * PATIENT.radius, d: START[1] + PATIENT.radius - D, h: PATIENT.h },
      { x: W, y: END[1] - PATIENT.radius, z: 0, w: END[0] + PATIENT.radius - W, d: 2 * PATIENT.radius, h: PATIENT.h },
    ],
    { width: WIDTH, pad: 4 },
  );
  const { iso, seg, slab, cylinder, quad, ring, shift } = createIso(frame);

  const node = (name, attrs = {}, parent) => {
    const n = document.createElementNS(NS, name);
    for (const [key, value] of Object.entries(attrs)) n.setAttribute(key, value);
    if (parent) parent.appendChild(n);
    return n;
  };
  const path = (parent, cls, d) => node("path", { class: cls, d }, parent);
  const solid = (parent, faces) => {
    path(parent, "left", faces.left);
    path(parent, "right", faces.right);
    path(parent, "edge", faces.edges);
    path(parent, "top", faces.top);
  };

  const svg = node("svg", {
    class: "bp-simuler",
    viewBox: `0 0 ${frame.width} ${frame.height}`,
    width: frame.width,
    height: frame.height,
    role: "img",
    "aria-label": "Simulation d'une journée dans un service d'urgences",
  });
  node("style", {}, svg).textContent = CSS;

  /* Sol et cadran : toujours derrière tout le reste. */
  const ground = node("g", {}, svg);
  const floor = slab(FLOOR);
  path(ground, "left", floor.left);
  path(ground, "right", floor.right);
  path(ground, "edge", floor.edges);
  path(ground, "floor", floor.top);

  const centre = [CLOCK.x, CLOCK.y, 0];
  path(ground, "dial", ring("z", centre, CLOCK.r, 48));
  let ticks = "";
  for (let k = 0; k < 12; k++) {
    const a = (k / 12) * 2 * Math.PI;
    const inner = CLOCK.r * (k % 3 ? 0.86 : 0.74);
    ticks += seg(
      iso(CLOCK.x + inner * Math.cos(a), CLOCK.y + inner * Math.sin(a), 0),
      iso(CLOCK.x + CLOCK.r * Math.cos(a), CLOCK.y + CLOCK.r * Math.sin(a), 0),
    );
  }
  path(ground, "etch", ticks);
  const hand = path(ground, "hand", "");
  path(ground, "hub", ring("z", centre, 1, 12));
  // Une aiguille qui tourne change de forme : son tracé est recalculé à partir de iso().
  const handAt = (t) => {
    const a = (t / 12) * 2 * Math.PI + Math.PI; // +x vers +y : sens horaire à l'écran
    const reach = CLOCK.r * 0.68;
    return seg(iso(...centre), iso(CLOCK.x + reach * Math.cos(a), CLOCK.y + reach * Math.sin(a), 0));
  };

  /* Solides : murs, mobilier, patients, repeints d'arrière en avant. */
  const solids = node("g", {}, svg);
  const items = [];

  // Les murs sont des boîtes jointives. Leurs faces sont peintes sans trait, puis seules les
  // arêtes qui ne tombent pas sur un joint sont tracées, pour qu'ils se lisent d'un seul tenant.
  const EPS = 1e-6;
  const inX = (b, x) => x >= b.x - EPS && x <= b.x + b.w + EPS;
  const inY = (b, y) => y >= b.y - EPS && y <= b.y + b.d + EPS;
  const same = (a, b) => Math.abs(a - b) < EPS;
  for (const a of WALLS) {
    const others = WALLS.filter((b) => b !== a);
    const [x1, y1, top] = [a.x + a.w, a.y + a.d, a.z + a.h];
    const coLeft = (px) => others.some((b) => same(b.y + b.d, y1) && inX(b, px));
    const coRight = (py) => others.some((b) => same(b.x + b.w, x1) && inY(b, py));
    const upright = (px, py) => seg(iso(px, py, a.z), iso(px, py, top));
    let d = seg(iso(a.x, y1, a.z), iso(x1, y1, a.z)) + seg(iso(x1, y1, a.z), iso(x1, a.y, a.z));
    if (!coLeft(a.x)) d += upright(a.x, y1);
    if (!coLeft(x1) && !coRight(y1)) d += upright(x1, y1);
    if (!coRight(a.y)) d += upright(x1, a.y);
    const covered = (mx, my) => others.some((b) => inX(b, mx) && inY(b, my));
    const alongX = (y) => {
      const cuts = [a.x, x1, ...others.flatMap((b) => [b.x, b.x + b.w]).filter((v) => v > a.x && v < x1)];
      cuts.sort((p, q) => p - q);
      for (let i = 0; i < cuts.length - 1; i++) {
        if (cuts[i + 1] - cuts[i] < EPS || covered((cuts[i] + cuts[i + 1]) / 2, y)) continue;
        d += seg(iso(cuts[i], y, top), iso(cuts[i + 1], y, top));
      }
    };
    const alongY = (x) => {
      const cuts = [a.y, y1, ...others.flatMap((b) => [b.y, b.y + b.d]).filter((v) => v > a.y && v < y1)];
      cuts.sort((p, q) => p - q);
      for (let i = 0; i < cuts.length - 1; i++) {
        if (cuts[i + 1] - cuts[i] < EPS || covered(x, (cuts[i] + cuts[i + 1]) / 2)) continue;
        d += seg(iso(x, cuts[i], top), iso(x, cuts[i + 1], top));
      }
    };
    const faces = slab(a);
    const g = node("g");
    path(g, "left", faces.left);
    path(g, "right", faces.right);
    path(g, "cap", faces.top);
    alongX(a.y);
    alongX(y1);
    alongY(a.x);
    alongY(x1);
    path(g, "edge", d);
    items.push({ el: g, box: a, id: items.length });
  }

  for (const bed of BEDS) {
    const g = node("g");
    solid(g, slab(bed));
    path(g, "etch", quad(bed.x + 2.5, bed.y + 2.5, bed.w - 5, 6, bed.h));
    items.push({ el: g, box: bed, id: items.length });
  }
  {
    const g = node("g");
    solid(g, slab(DESK));
    items.push({ el: g, box: DESK, id: items.length });
  }
  const boxAround = (x, y) => ({
    x: x - PATIENT.radius,
    y: y - PATIENT.radius,
    z: 0,
    w: 2 * PATIENT.radius,
    d: 2 * PATIENT.radius,
    h: PATIENT.h,
  });
  {
    const g = node("g");
    solid(g, cylinder(STAFF));
    items.push({ el: g, box: boxAround(STAFF.x, STAFF.y), id: items.length });
  }

  // Les patients sont dessinés une fois à l'origine du monde, puis déplacés avec shift().
  const figure = cylinder({ x: 0, y: 0, z: 0, ...PATIENT });
  const patients = Array.from({ length: POOL }, () => {
    const g = node("g", { class: "patient" });
    solid(g, figure);
    const item = { el: g, box: boxAround(0, 0), id: items.length, active: false };
    items.push(item);
    return item;
  });

  let painted = "";
  function draw(t) {
    hand.setAttribute("d", handAt(t));
    for (const p of patients) p.active = false;
    const last = Math.floor(t / SPAWN);
    for (let j = Math.ceil((t - MAX_LIFE) / SPAWN); j <= last; j++) {
      const r = ROUTES[((j % 3) + 3) % 3];
      const age = t - j * SPAWN;
      if (age < 0 || age > r.life) continue;
      const p = patients[((j % POOL) + POOL) % POOL];
      const { x, y, opacity } = locate(r, age);
      const move = shift(x, y, 0);
      p.active = true;
      p.box = boxAround(x, y);
      p.el.setAttribute("transform", `translate(${move.x} ${move.y})`);
      p.el.setAttribute("opacity", opacity.toFixed(2));
    }
    const order = depthSort(
      items.filter((item) => item.active !== false),
      (item) => item.box,
    );
    const key = order.map((item) => item.id).join(",");
    if (key !== painted) {
      painted = key;
      solids.replaceChildren(...order.map((item) => item.el));
    }
  }

  el.appendChild(svg);

  /* Boucle : le temps n'avance que si le dessin est visible et que le mouvement est permis. */
  const reduced = window.matchMedia("(prefers-reduced-motion: reduce)");
  const STILL = 21.5; // un instant où le service est plein, pour l'état figé
  let time = STILL;
  let raf = 0;
  let before = 0;
  let visible = true;
  const tick = (now) => {
    time += Math.min(0.1, Math.max(0, (now - before) / 1000));
    before = now;
    draw(time);
    raf = requestAnimationFrame(tick);
  };
  const sync = () => {
    cancelAnimationFrame(raf);
    raf = 0;
    if (reduced.matches) {
      time = STILL;
      draw(time);
    } else if (visible) {
      before = performance.now();
      raf = requestAnimationFrame(tick);
    }
  };
  draw(time);
  let observer = null;
  if ("IntersectionObserver" in window) {
    observer = new IntersectionObserver((entries) => {
      visible = entries[entries.length - 1].isIntersecting;
      sync();
    });
    observer.observe(svg);
  }
  reduced.addEventListener("change", sync);
  sync();

  return () => {
    cancelAnimationFrame(raf);
    reduced.removeEventListener("change", sync);
    if (observer) observer.disconnect();
    svg.remove();
  };
}
