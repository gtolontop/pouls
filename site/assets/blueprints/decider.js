// Blueprint « Décider » : un interrupteur du pupitre bascule, la liaison s'allume jusqu'au
// service, les lits passent à l'état appliqué un par un. Boucle de 7 s.
import { createIso, fit, depthSort } from "/assets/iso.js";

const NS = "http://www.w3.org/2000/svg";
let uid = 0;

// --- Monde (unités, pas des pixels) --------------------------------------------------------
const desk = { x: 0, y: 68, z: 0, w: 80, d: 44, h: 20 };
const ward = { x: 100, y: 0, z: 0, w: 90, d: 52, h: 8, wall: 3, floor: 2 };

const KEY = { w: 9, d: 9, h: 5, pitch: 14, x0: 7.5, y: 93 };
const ACTIVE_KEY = 3;
const SUNK = 0.62; // part de la hauteur perdue quand l'interrupteur est enfoncé
const keys = Array.from({ length: 5 }, (_, i) => ({
  x: desk.x + KEY.x0 + i * KEY.pitch,
  y: KEY.y,
  z: desk.z + desk.h,
  w: KEY.w,
  d: KEY.d,
  h: KEY.h,
}));

const BED = { w: 11, d: 26, h: 3.5, gap: 8, count: 4 };
const inside = {
  x: ward.x + ward.wall,
  y: ward.y + ward.wall,
  z: ward.z + ward.floor,
  w: ward.w - 2 * ward.wall,
};
const bedsWidth = BED.count * BED.w + (BED.count - 1) * BED.gap;
const beds = Array.from({ length: BED.count }, (_, i) => ({
  x: inside.x + (inside.w - bedsWidth) / 2 + i * (BED.w + BED.gap),
  y: inside.y + 3,
  z: inside.z,
  w: BED.w,
  d: BED.d,
  h: BED.h,
}));

// Liaison au sol : sort de la face droite du pupitre, file en x, tourne à angle droit vers le service.
const LINK = { y: 90, x: ward.x + ward.w / 2, half: 2 };
const LEG1 = LINK.x - (desk.x + desk.w);
const LEG2 = LINK.y - LINK.half - (ward.y + ward.d);

// --- Temps (ms) ----------------------------------------------------------------------------
const T = {
  loop: 7000,
  press: 800,
  travel: 400,
  linkStart: 1200,
  linkEnd: 2200,
  bedsStart: 2300,
  bedStagger: 110,
  reset: 5600,
};
const easeOut = (p) => 1 - (1 - p) ** 3;
const easeInOut = (p) => (p < 0.5 ? 4 * p ** 3 : 1 - (-2 * p + 2) ** 3 / 2);
const clamp01 = (v) => Math.min(1, Math.max(0, v));

const STYLE = `
.bp-decider {
  --iso-surface: #FFFFFF;
  --iso-ink: #0A1628;
  --iso-accent: #0891B2;
  --iso-top: var(--iso-surface);
  --iso-left: color-mix(in oklab, var(--iso-surface), var(--iso-ink) 3%);
  --iso-right: color-mix(in oklab, var(--iso-surface), var(--iso-ink) 7%);
  --iso-edge: color-mix(in oklab, var(--iso-surface), var(--iso-ink) 32%);
  --iso-etch: color-mix(in oklab, var(--iso-surface), var(--iso-ink) 16%);
  display: block;
  max-width: 100%;
  height: auto;
  overflow: visible;
}
.bp-decider path {
  stroke-width: 1;
  stroke-linejoin: round;
  stroke-linecap: round;
  vector-effect: non-scaling-stroke;
  transition: fill .3s ease, stroke .3s ease, opacity .3s ease;
}
.bp-decider .on {
  --iso-top: color-mix(in oklab, var(--iso-surface), var(--iso-accent) 8%);
  --iso-left: color-mix(in oklab, var(--iso-surface), var(--iso-accent) 16%);
  --iso-right: color-mix(in oklab, var(--iso-surface), var(--iso-accent) 26%);
  --iso-edge: var(--iso-accent);
  --iso-etch: var(--iso-accent);
}
.bp-decider .top { fill: var(--iso-top); stroke: var(--iso-edge); }
.bp-decider .left { fill: var(--iso-left); stroke: none; }
.bp-decider .right { fill: var(--iso-right); stroke: none; }
.bp-decider .edges, .bp-decider .rim, .bp-decider .link { fill: none; stroke: var(--iso-edge); }
.bp-decider .etch { fill: none; stroke: var(--iso-etch); }
.bp-decider .link-on {
  fill: color-mix(in oklab, var(--iso-surface), var(--iso-accent) 8%);
  stroke: var(--iso-accent);
  opacity: 0;
}
.bp-decider .link-on.lit { opacity: 1; }
@media (prefers-reduced-motion: reduce) {
  .bp-decider path { transition: none; }
}
`;

export function mount(el) {
  const id = `bp-decider-${++uid}`;
  const frame = fit(
    [
      desk,
      ...keys,
      { ...ward },
      { x: desk.x + desk.w, y: LINK.y - LINK.half, z: 0, w: LEG1 + LINK.half, d: 2 * LINK.half, h: 0 },
    ],
    { width: 360, pad: 6 },
  );
  const k = createIso({ scale: frame.scale, origin: frame.origin });
  const { iso, seg, face, quad } = k;

  const solid = (p) =>
    `<path class="left" d="${p.left}"/><path class="right" d="${p.right}"/>` +
    `<path class="edges" d="${p.edges}"/><path class="top" d="${p.top}"/>`;

  // Ruban de liaison, allumé sur une longueur `dist` depuis le pupitre.
  const x0 = desk.x + desk.w;
  const [ya, yb] = [LINK.y - LINK.half, LINK.y + LINK.half];
  const ribbon = (dist) => {
    if (dist <= 0) return "";
    if (dist <= LEG1 - LINK.half) return quad(x0, ya, dist, 2 * LINK.half, 0);
    const end = ya - clamp01((dist - LEG1) / LEG2) * LEG2;
    return face([
      [x0, ya, 0],
      [LINK.x - LINK.half, ya, 0],
      [LINK.x - LINK.half, end, 0],
      [LINK.x + LINK.half, end, 0],
      [LINK.x + LINK.half, yb, 0],
      [x0, yb, 0],
    ]);
  };
  const LINK_LEN = LEG1 + LEG2;

  // Pupitre : écran gravé sur le dessus, panneau sur la face gauche, ouïes sur la face droite.
  const dz = desk.z + desk.h;
  const fy = desk.y + desk.d;
  const fx = desk.x + desk.w;
  let deskEtch =
    quad(desk.x + 8, desk.y + 6, desk.w - 16, 13, dz) +
    seg(iso(desk.x + 13, desk.y + 10.5, dz), iso(desk.x + 40, desk.y + 10.5, dz)) +
    seg(iso(desk.x + 13, desk.y + 14.5, dz), iso(desk.x + 30, desk.y + 14.5, dz)) +
    face([
      [desk.x + 5, fy, 4],
      [fx - 5, fy, 4],
      [fx - 5, fy, desk.h - 4],
      [desk.x + 5, fy, desk.h - 4],
    ]);
  for (let y = desk.y + 10; y <= fy - 10; y += 4) {
    deskEtch += seg(iso(fx, y, 6), iso(fx, y, desk.h - 6));
  }

  // Les interrupteurs sont des blocs dont la hauteur dit l'état : haut = repos, bas = enclenché.
  const keysSvg = keys.map((box, i) => `<g data-key="${i}">${solid(k.slab(box))}</g>`).join("");

  // Service : boîte ouverte, lits rangés le long du mur du fond.
  const box = k.openBox(ward);
  const bedsSvg = depthSort(beds.map((b, i) => ({ ...b, i })))
    .map((b) => {
      const top = b.z + b.h;
      const detail =
        quad(b.x + 2, b.y + 2, b.w - 4, 5, top) + seg(iso(b.x, b.y + 11, top), iso(b.x + b.w, b.y + 11, top));
      return `<g data-bed="${b.i}">${solid(k.slab(b))}<path class="etch" d="${detail}"/></g>`;
    })
    .join("");
  const wardSvg =
    solid(box.outer) +
    `<g clip-path="url(#${id}-ward)">` +
    `<path class="right" d="${box.innerRight}"/><path class="left" d="${box.innerLeft}"/>` +
    `<path class="left" d="${box.floor}"/><path class="edges" d="${box.innerEdges}"/>${bedsSvg}</g>` +
    `<path class="rim" d="${box.rim}"/>`;
  const deskSvg = solid(k.slab(desk)) + `<path class="etch" d="${deskEtch}"/>` + keysSvg;

  const solids = depthSort([
    { box: desk, svg: deskSvg },
    { box: ward, svg: wardSvg },
  ], (s) => s.box)
    .map((s) => s.svg)
    .join("");

  const svg = document.createElementNS(NS, "svg");
  svg.setAttribute("class", "bp-decider");
  svg.setAttribute("viewBox", `0 0 ${frame.width} ${frame.height}`);
  svg.setAttribute("width", frame.width);
  svg.setAttribute("height", frame.height);
  svg.setAttribute("aria-hidden", "true");
  svg.innerHTML =
    `<style>${STYLE}</style><defs>` +
    `<clipPath id="${id}-ward"><path d="${box.rim}"/></clipPath>` +
    `</defs>` +
    `<path class="link" d="${ribbon(LINK_LEN)}"/><path class="link-on" d=""/>` +
    solids;
  el.appendChild(svg);

  const keyGroup = svg.querySelector(`[data-key="${ACTIVE_KEY}"]`);
  const keyPaths = ["left", "right", "edges", "top"].map((role) => [role, keyGroup.querySelector(`.${role}`)]);
  const linkOn = svg.querySelector(".link-on");
  const bedGroups = beds.map((_, i) => svg.querySelector(`[data-bed="${i}"]`));

  let lastDist = -1;
  let lastSunk = -1;
  const render = (t) => {
    // Interrupteur : s'enfonce, prend l'accent une fois en place, remonte à la remise à zéro.
    const sunk =
      t < T.reset
        ? easeOut(clamp01((t - T.press) / T.travel))
        : 1 - easeOut(clamp01((t - T.reset) / T.travel));
    if (sunk !== lastSunk) {
      const faces = k.slab({ ...keys[ACTIVE_KEY], h: KEY.h * (1 - sunk * SUNK) });
      keyPaths.forEach(([role, path]) => path.setAttribute("d", faces[role]));
      lastSunk = sunk;
    }
    const live = t >= T.press + T.travel && t < T.reset;
    keyGroup.classList.toggle("on", live);

    const dist = easeInOut(clamp01((t - T.linkStart) / (T.linkEnd - T.linkStart))) * LINK_LEN;
    if (dist !== lastDist) {
      linkOn.setAttribute("d", ribbon(dist));
      lastDist = dist;
    }
    linkOn.classList.toggle("lit", t >= T.linkStart && t < T.reset);

    bedGroups.forEach((g, i) => {
      g.classList.toggle("on", t >= T.bedsStart + i * T.bedStagger && t < T.reset);
    });
  };

  const reduced = window.matchMedia("(prefers-reduced-motion: reduce)");
  let raf = 0;
  let visible = true;
  const tick = (now) => {
    render(now % T.loop);
    raf = requestAnimationFrame(tick);
  };
  const sync = () => {
    cancelAnimationFrame(raf);
    raf = 0;
    if (reduced.matches) render(T.reset - 1);
    else if (visible) raf = requestAnimationFrame(tick);
  };

  let observer = null;
  if ("IntersectionObserver" in window) {
    observer = new IntersectionObserver(([entry]) => {
      visible = entry.isIntersecting;
      sync();
    });
    observer.observe(svg);
  }
  reduced.addEventListener?.("change", sync);
  sync();

  return () => {
    cancelAnimationFrame(raf);
    observer?.disconnect();
    reduced.removeEventListener?.("change", sync);
    svg.remove();
  };
}
