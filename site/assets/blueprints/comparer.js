// Blueprint « Comparer » : deux unités identiques, scénario A (derrière, à gauche) contre
// scénario B (devant, à droite). Un cylindre = un patient en attente ; la hauteur de la colonne
// à côté de chaque unité = le temps d'attente, proportionnel à la file.
import { createIso, fit, depthSort } from "/assets/iso.js";

const NS = "http://www.w3.org/2000/svg";
const LOOP = 8; // secondes

// --- Monde (unités, pas des pixels) -------------------------------------------------------
const N = 6; // patients par file au départ
const SPACING = 10.5; // entre deux patients, le long de y
const PATIENT = { radius: 3.3, h: 8.5 };
const COL = { base: 2, per: 6.5 }; // hauteur de colonne = base + per × file
const WARD = { w: 44, d: 30, h: 22 };
const QUEUE_Y = 39; // centre du premier patient, devant la porte
const DOOR_X = 8; // retrait de la porte sur la façade
const DOOR_W = 12;

const plate = { x: -9, y: -9, z: -3, w: 160, d: 113, h: 3 };

/** Un scénario : son unité, sa colonne, sa file, et les instants où un patient est pris en charge. */
const scenario = (ox, served) => ({
  ward: { x: ox, y: 0, z: 0, ...WARD },
  col: { x: ox + WARD.w + 7, y: 16, z: 0, w: 11, d: 11 },
  qx: ox + DOOR_X + DOOR_W / 2,
  served,
});
const A = scenario(0, [1.5, 3.5]);
const B = scenario(80, [0.9, 1.6, 2.3, 3.0, 3.7]);
const SETTLED = 4.3; // B a fini de se vider : sa colonne passe à l'accent
const RESET = 6.9; // les files se reforment
const FINAL = 5.6; // état montré sans animation

const colHeight = (q) => COL.base + COL.per * q;
const queueBox = (s) => ({
  x: s.qx - PATIENT.radius,
  y: WARD.d,
  z: 0,
  w: 2 * PATIENT.radius,
  d: QUEUE_Y - WARD.d + (N - 1) * SPACING + PATIENT.radius,
  h: PATIENT.h + 8, // un patient qui arrive tombe de 8 unités
});
const colBox = (s) => ({ ...s.col, h: colHeight(N) });

// --- Cadre et projection ------------------------------------------------------------------
const frame = fit([plate, A.ward, B.ward, colBox(A), colBox(B), queueBox(A), queueBox(B)], {
  width: 360,
  pad: 2,
});
const k = createIso({ scale: frame.scale, origin: frame.origin });

const clamp = (v) => Math.max(0, Math.min(1, v));
const ease = (v) => {
  const c = clamp(v);
  return c * c * (3 - 2 * c);
};

const el = (name, attrs = {}, parent) => {
  const node = document.createElementNS(NS, name);
  for (const [key, value] of Object.entries(attrs)) node.setAttribute(key, value);
  if (parent) parent.appendChild(node);
  return node;
};

/** Les quatre chemins d'un solide, dans l'ordre où ils se peignent. */
const solid = (parent, faces) => ({
  left: el("path", { class: "left", d: faces.left }, parent),
  right: el("path", { class: "right", d: faces.right }, parent),
  edges: el("path", { class: "edges", d: faces.edges }, parent),
  top: el("path", { class: "top", d: faces.top }, parent),
});

const STYLE = `
.bp-comparer {
  --bp-surface: var(--iso-surface, #FFFFFF);
  --bp-ink: var(--iso-ink, #0A1628);
  --bp-accent: var(--iso-accent, #0891B2);
  --bp-top: var(--bp-surface);
  --bp-left: color-mix(in oklab, var(--bp-surface), var(--bp-ink) 3%);
  --bp-right: color-mix(in oklab, var(--bp-surface), var(--bp-ink) 7%);
  --bp-edge: color-mix(in oklab, var(--bp-surface), var(--bp-ink) 32%);
  --bp-etch: color-mix(in oklab, var(--bp-surface), var(--bp-ink) 16%);
  display: block; max-width: 100%; height: auto; overflow: visible;
}
.bp-comparer path { stroke-width: 1; stroke-linecap: round; stroke-linejoin: round; stroke: none; }
.bp-comparer .top { fill: var(--bp-top); stroke: var(--bp-edge); }
.bp-comparer .left { fill: var(--bp-left); }
.bp-comparer .right { fill: var(--bp-right); }
.bp-comparer .edges { fill: none; stroke: var(--bp-edge); }
.bp-comparer .etch { fill: none; stroke: var(--bp-etch); }
.bp-comparer .col path { transition: fill .3s ease, stroke .3s ease; }
.bp-comparer .col.on .top { fill: color-mix(in oklab, var(--bp-surface), var(--bp-accent) 8%); stroke: var(--bp-accent); }
.bp-comparer .col.on .left { fill: color-mix(in oklab, var(--bp-surface), var(--bp-accent) 16%); }
.bp-comparer .col.on .right { fill: color-mix(in oklab, var(--bp-surface), var(--bp-accent) 26%); }
.bp-comparer .col.on .edges { stroke: var(--bp-accent); }
@media (prefers-reduced-motion: reduce) { .bp-comparer .col path { transition: none; } }
`;

/** Détail gravé d'une unité : porte face à la file, fenêtre, trappe en toiture. */
function wardEtch({ x, y, z, w, d, h }) {
  const front = y + d;
  const door = k.face([
    [x + DOOR_X, front, z],
    [x + DOOR_X, front, z + 15],
    [x + DOOR_X + DOOR_W, front, z + 15],
    [x + DOOR_X + DOOR_W, front, z],
  ]);
  const leaf = k.seg(k.iso(x + DOOR_X + DOOR_W / 2, front, z), k.iso(x + DOOR_X + DOOR_W / 2, front, z + 15));
  const frontWindow = k.face([
    [x + 26, front, z + 9],
    [x + 26, front, z + 16],
    [x + 38, front, z + 16],
    [x + 38, front, z + 9],
  ]);
  const roof = k.quad(x + 6, y + 6, 14, 10, z + h);
  return door + leaf + frontWindow + roof;
}

function build(svg) {
  el("style", {}, svg).textContent = STYLE;

  const parts = [
    { kind: "plate", box: plate },
    ...[A, B].flatMap((s) => [
      { kind: "ward", box: s.ward, s },
      { kind: "col", box: colBox(s), s },
      { kind: "queue", box: queueBox(s), s },
    ]),
  ];

  for (const part of depthSort(parts, (p) => p.box)) {
    const { kind, s } = part;
    if (kind === "plate") {
      solid(el("g", { class: "plate" }, svg), k.slab(plate));
    } else if (kind === "ward") {
      const g = el("g", { class: "ward" }, svg);
      solid(g, k.slab(s.ward));
      el("path", { class: "etch", d: wardEtch(s.ward) }, g);
    } else if (kind === "col") {
      // L'empreinte au sol marque la place de la colonne ; le solide est recalculé à chaque image.
      const g = el("g", { class: "col" }, svg);
      s.colGroup = g;
      s.colPaths = solid(g, k.slab(colBox(s)));
    } else {
      // Un seul tracé de cylindre, à la première place ; chaque patient est déplacé par shift().
      const g = el("g", { class: "queue" }, svg);
      const shape = k.cylinder({ x: s.qx, y: QUEUE_Y, z: 0, ...PATIENT });
      s.patients = Array.from({ length: N }, () => {
        const p = el("g", { class: "patient" }, g);
        solid(p, shape);
        return p;
      });
    }
  }
}

/** Fraction de patients pris en charge à l'instant t (chaque prise en charge dure 0,45 s). */
const servedAt = (s, t) => s.served.reduce((sum, at) => sum + ease((t - at) / 0.45), 0);

function render(t) {
  for (const s of [A, B]) {
    const done = s.served.length;
    const gone = servedAt(s, t);
    const back = t >= RESET; // la file se reforme
    const refill = back ? ease((t - RESET) / 0.9) : 0;

    // Colonne : sa hauteur suit la longueur de la file.
    const queue = N - gone + done * refill;
    const faces = k.slab({ ...s.col, h: colHeight(queue) });
    for (const key of ["left", "right", "edges", "top"]) s.colPaths[key].setAttribute("d", faces[key]);

    // Patients, du plus proche de la porte au plus éloigné (ordre de peinture inchangé).
    // slot = place dans la file ; un slot négatif est un patient qui franchit la porte.
    s.patients.forEach((node, i) => {
      let slot = i - gone;
      let opacity = 1;
      let dz = 0;
      if (back) {
        // Ceux qui restent ne bougent pas ; les nouveaux arrivent par le bout de la file.
        slot = i < done ? N - done + i : i - done;
        if (i < done) {
          const arrive = ease((t - RESET - i * 0.05) / 0.4);
          opacity = clamp(arrive * 2.5);
          dz = (1 - arrive) * 8;
        }
      } else if (slot < 0) {
        opacity = clamp(1 + slot * 1.6);
        slot *= 0.55; // un pas vers la porte, puis il disparaît
      }
      const { x, y } = k.shift(0, slot * SPACING, dz);
      node.setAttribute("transform", `translate(${x} ${y})`);
      node.setAttribute("opacity", opacity.toFixed(3));
    });
  }
  B.colGroup.classList.toggle("on", t >= SETTLED && t < RESET);
}

/** Monte le dessin dans `el` et lance la boucle. Renvoie une fonction d'arrêt. */
export function mount(target) {
  const svg = el("svg", {
    class: "bp-comparer",
    viewBox: `0 0 ${frame.width} ${frame.height}`,
    width: frame.width,
    height: frame.height,
    role: "img",
    "aria-label": "Deux scénarios comparés : la file d'attente du second se vide plus vite et son temps d'attente baisse davantage.",
  });
  build(svg);
  target.appendChild(svg);

  const still = window.matchMedia("(prefers-reduced-motion: reduce)");
  let raf = 0;
  let visible = true;
  let start = null;

  const tick = (now) => {
    if (start === null) start = now;
    render(((now - start) / 1000) % LOOP);
    raf = visible ? requestAnimationFrame(tick) : 0;
  };
  const run = () => {
    cancelAnimationFrame(raf);
    raf = 0;
    if (still.matches) render(FINAL);
    else if (visible) raf = requestAnimationFrame(tick);
  };

  const observer =
    "IntersectionObserver" in window
      ? new IntersectionObserver(([entry]) => {
          visible = entry.isIntersecting;
          run();
        })
      : null;
  observer?.observe(svg);
  still.addEventListener?.("change", run);
  render(still.matches ? FINAL : 0);
  run();

  return () => {
    cancelAnimationFrame(raf);
    observer?.disconnect();
    still.removeEventListener?.("change", run);
    svg.remove();
  };
}
