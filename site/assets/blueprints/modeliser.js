// Étape « Modéliser » : les pièces sortent du plateau une à une, puis les lits s'y posent.
import { createIso, fit, depthSort } from "/assets/iso.js";

const WIDTH = 360;
const LOOP = 7; // secondes
const WALL = 2.5; // épaisseur des cloisons
const HEIGHT = 13; // hauteur des cloisons
const FALL = 24; // hauteur d'où tombe un lit
const BED = { w: 9, d: 17, h: 3.5 };

const PLATE = { x: 0, y: 0, z: -5, w: 160, d: 112, h: 5 };

// Les pièces, dans l'ordre de lecture : rangée du fond, puis rangée de devant.
// `beds` : coin arrière de chaque lit, relatif à l'intérieur de la pièce.
const ROOMS = [
  { x: 8, y: 8, w: 40, d: 38, beds: [[5, 2.5]] },
  { x: 52, y: 8, w: 40, d: 38, beds: [[5, 2.5]] },
  { x: 96, y: 8, w: 56, d: 38, beds: [] },
  { x: 8, y: 66, w: 58, d: 38, beds: [[5, 2.5], [21, 2.5]] },
  { x: 70, y: 66, w: 38, d: 38, beds: [[5, 2.5]] },
  { x: 112, y: 66, w: 40, d: 38, beds: [] },
].map((room) => ({ ...room, z: 0, h: HEIGHT }));

const clamp = (v) => Math.min(1, Math.max(0, v));
const easeOut = (p) => 1 - (1 - p) ** 3;
const easeInOut = (p) => (p < 0.5 ? 4 * p ** 3 : 1 - (-2 * p + 2) ** 3 / 2);

// Calendrier de la boucle, en secondes.
const RISE = { at: 0.4, gap: 0.17, len: 0.55 };
const DROP = { at: 2.1, gap: 0.2, len: 0.45 };
const LEAVE = { at: 5.3, len: 0.2 };
const SINK = { at: 5.6, gap: 0.05, len: 0.6 };

/** L'état du dessin à l'instant t : pure fonction du temps. */
function stateAt(t, roomCount, bedCount) {
  const sunk = Array.from({ length: roomCount }, (_, i) => {
    const up = easeOut(clamp((t - RISE.at - i * RISE.gap) / RISE.len));
    const down = easeInOut(clamp((t - SINK.at - i * SINK.gap) / SINK.len));
    return 1 - up + down;
  });
  const beds = Array.from({ length: bedCount }, (_, i) => {
    const p = clamp((t - DROP.at - i * DROP.gap) / DROP.len);
    const gone = clamp((t - LEAVE.at) / LEAVE.len);
    return { lift: 1 - easeOut(p), opacity: clamp(p * 4) * (1 - gone) };
  });
  return { sunk, beds };
}

let mounts = 0;

export function mount(el) {
  const id = `bp-modeliser-${++mounts}`;
  const bedBoxes = ROOMS.flatMap((room) =>
    room.beds.map(([bx, by]) => ({ x: room.x + WALL + bx, y: room.y + WALL + by, z: 0, ...BED })),
  );
  const frame = fit(
    [PLATE, ...ROOMS, ...bedBoxes, ...bedBoxes.map((bed) => ({ ...bed, z: FALL }))],
    { width: WIDTH, pad: 2 },
  );
  const k = createIso(frame);
  const fallPx = k.shift(0, 0, FALL).y;

  const plate = k.slab(PLATE);
  let defs = "";
  let body =
    `<path class="left" d="${plate.left}"/><path class="right" d="${plate.right}"/>` +
    `<path class="edge" d="${plate.edges}"/><path class="top" d="${plate.top}"/>`;

  let bedIndex = 0;
  depthSort(ROOMS.map((room, index) => ({ room, index })), (item) => item.room).forEach(
    ({ room, index }) => {
      const solid = k.rising(room);
      const [ix, iy, iw, id2] = [room.x + WALL, room.y + WALL, room.w - 2 * WALL, room.d - 2 * WALL];
      const opening = k.quad(ix, iy, iw, id2, HEIGHT);
      // Ce qu'on voit au-dessus des deux cloisons de devant : l'ouverture, prolongée vers le haut.
      const above = k.pathOf([
        k.iso(ix, iy + id2, HEIGHT),
        k.iso(ix + iw, iy + id2, HEIGHT),
        k.iso(ix + iw, iy, HEIGHT),
        k.iso(ix + iw, iy, HEIGHT + FALL + 20),
        k.iso(ix, iy + id2, HEIGHT + FALL + 20),
      ]);
      defs +=
        `<clipPath id="${id}-s${index}"><path d="${solid.silhouette}"/></clipPath>` +
        `<clipPath id="${id}-o${index}"><path d="${opening}"/></clipPath>` +
        `<clipPath id="${id}-a${index}"><path d="${above}"/></clipPath>`;

      const backLeft = k.face([[ix, iy, 0], [ix + iw, iy, 0], [ix + iw, iy, HEIGHT], [ix, iy, HEIGHT]]);
      const backRight = k.face([[ix, iy, 0], [ix, iy + id2, 0], [ix, iy + id2, HEIGHT], [ix, iy, HEIGHT]]);
      const corner = k.seg(k.iso(ix, iy, 0), k.iso(ix, iy, HEIGHT));
      const floor = k.quad(ix, iy, iw, id2, 0);

      body +=
        `<path class="edge" d="${solid.base}"/>` +
        `<g clip-path="url(#${id}-s${index})"><g data-room="${index}" data-drop="${solid.drop}">` +
        `<g data-sides><path class="left" d="${solid.left}"/><path class="right" d="${solid.right}"/>` +
        `<path class="edge" d="${solid.edges}"/></g>` +
        `<g clip-path="url(#${id}-o${index})">` +
        `<path class="left" d="${backLeft}"/><path class="right" d="${backRight}"/>` +
        `<path class="edge" d="${corner}"/>` +
        `<g data-floor><path class="top" d="${floor}"/></g>` +
        `</g>` +
        `<path class="top ring" d="${solid.top}${opening}"/>` +
        `</g></g>`;

      if (room.beds.length) {
        const beds = depthSort(room.beds.map(([bx, by]) => ({ x: ix + bx, y: iy + by, z: 0, ...BED })));
        body += `<g clip-path="url(#${id}-a${index})">`;
        // L'ordre de chute suit l'ordre de lecture, pas l'ordre de peinture.
        const order = room.beds.map((_, n) => bedIndex + n);
        beds.forEach((bed) => {
          const n = order[room.beds.findIndex(([bx]) => ix + bx === bed.x)];
          const s = k.slab(bed);
          const pillow = k.quad(bed.x + 1.8, bed.y + 1.6, bed.w - 3.6, 3.6, bed.h);
          const sheet = k.seg(k.iso(bed.x, bed.y + 7.5, bed.h), k.iso(bed.x + bed.w, bed.y + 7.5, bed.h));
          body +=
            `<g class="bed" data-bed="${n}">` +
            `<path class="left" d="${s.left}"/><path class="right" d="${s.right}"/>` +
            `<path class="edge" d="${s.edges}"/><path class="top" d="${s.top}"/>` +
            `<path class="edge" d="${pillow}${sheet}"/></g>`;
        });
        body += `</g>`;
        bedIndex += room.beds.length;
      }
    },
  );

  const style = `
.bp-modeliser{--iso-surface:#FFFFFF;--iso-ink:#0A1628;--iso-accent:#0891B2;
--bp-top:var(--iso-surface);
--bp-left:color-mix(in srgb,var(--iso-ink) 3%,var(--iso-surface));
--bp-right:color-mix(in srgb,var(--iso-ink) 7%,var(--iso-surface));
--bp-edge:color-mix(in srgb,var(--iso-ink) 32%,var(--iso-surface));
display:block;max-width:100%;height:auto;overflow:visible}
.bp-modeliser path{stroke:var(--bp-edge);stroke-width:1;stroke-linejoin:round;stroke-linecap:round}
.bp-modeliser .top{fill:var(--bp-top)}
.bp-modeliser .left{fill:var(--bp-left)}
.bp-modeliser .right{fill:var(--bp-right)}
.bp-modeliser .edge{fill:none}
.bp-modeliser .ring{fill-rule:evenodd}
.bp-modeliser .bed path{stroke:var(--iso-accent)}
.bp-modeliser .bed .top{fill:color-mix(in srgb,var(--iso-accent) 8%,var(--iso-surface))}
.bp-modeliser .bed .left{fill:color-mix(in srgb,var(--iso-accent) 16%,var(--iso-surface))}
.bp-modeliser .bed .right{fill:color-mix(in srgb,var(--iso-accent) 26%,var(--iso-surface))}`;

  el.insertAdjacentHTML(
    "beforeend",
    `<svg class="bp-modeliser" xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${frame.width} ${frame.height}" ` +
      `width="${frame.width}" height="${frame.height}" fill="none" aria-hidden="true">` +
      `<style>${style}</style><defs>${defs}</defs>${body}</svg>`,
  );
  const svg = el.lastElementChild;

  const rooms = [...svg.querySelectorAll("[data-room]")]
    .sort((a, b) => a.dataset.room - b.dataset.room)
    .map((node) => ({
      node,
      floor: node.querySelector("[data-floor]"),
      sides: node.querySelector("[data-sides]"),
      drop: Number(node.dataset.drop),
    }));
  const beds = [...svg.querySelectorAll("[data-bed]")].sort((a, b) => a.dataset.bed - b.dataset.bed);

  function draw(t) {
    const state = stateAt(t, rooms.length, beds.length);
    rooms.forEach(({ node, floor, sides, drop }, i) => {
      // À plat, il ne reste que le tracé de la pièce sur le plateau.
      sides.setAttribute("visibility", state.sunk[i] > 0.995 ? "hidden" : "visible");
      const y = (drop * state.sunk[i]).toFixed(2);
      node.setAttribute("transform", `translate(0 ${y})`);
      // Le sol reste celui du plateau : il ne descend pas avec les cloisons.
      floor.setAttribute("transform", `translate(0 ${-y})`);
    });
    beds.forEach((node, i) => {
      node.setAttribute("transform", `translate(0 ${(fallPx * state.beds[i].lift).toFixed(2)})`);
      node.style.opacity = state.beds[i].opacity.toFixed(3);
    });
  }

  const still = window.matchMedia("(prefers-reduced-motion: reduce)");
  let raf = 0;
  let start = 0;
  let visible = true;

  const tick = (now) => {
    if (!start) start = now;
    draw(((now - start) / 1000) % LOOP);
    raf = requestAnimationFrame(tick);
  };
  const stop = () => {
    cancelAnimationFrame(raf);
    raf = 0;
  };
  const sync = () => {
    stop();
    if (still.matches) draw(LEAVE.at - 0.5); // l'état fini, sans mouvement
    else if (visible) raf = requestAnimationFrame(tick);
  };

  still.addEventListener("change", sync);
  let observer = null;
  if ("IntersectionObserver" in window) {
    observer = new IntersectionObserver(([entry]) => {
      visible = entry.isIntersecting;
      sync();
    });
    observer.observe(svg);
  }
  draw(still.matches ? LEAVE.at - 0.5 : 0);
  sync();

  return () => {
    stop();
    still.removeEventListener("change", sync);
    observer?.disconnect();
    svg.remove();
  };
}
