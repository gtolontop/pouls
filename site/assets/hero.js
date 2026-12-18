// Le hero : un hôpital isométrique qui s'ouvre étage par étage au défilement.
// Un lit cyan est un lit occupé ; les points cyan qui circulent sont les patients.
import { createIso, depthSort, fit } from "/assets/iso.js?v=13";

const stage = document.querySelector(".scene");
if (stage) build(stage);

function build(scene) {
  const W = 160, D = 104, H = 14, GAP = 46, WALL = 2.5, FLOOR = 3;
  const FLOORS = [
    { name: "Urgences", note: "Accueil et tri" },
    { name: "Imagerie", note: "Scanner et IRM" },
    { name: "Bloc opératoire", note: "Salles et réveil" },
    { name: "Hospitalisation", note: "Lits et sorties" },
  ];
  const ground = { x: -22, y: -22, z: -3, w: W + 78, d: D + 60, h: 3 };
  const at = (i, e) => i * H + i * GAP * e;
  const boxes = [ground, ...FLOORS.flatMap((_, i) => [0, 1].map((e) => ({ x: 0, y: 0, z: at(i, e), w: W, d: D, h: H })))];
  const frame = fit(boxes, { width: 820, pad: 24 });
  const k = createIso({ scale: frame.scale, origin: frame.origin });

  const solid = ({ left, right, edges, top }) =>
    `<path class="left" d="${left}"/><path class="right" d="${right}"/><path class="edges" d="${edges}"/><path class="top" d="${top}"/>`;

  // Les lits : une rangée le long de la façade gauche, une colonne le long de la façade droite.
  const beds = [
    ...Array.from({ length: 8 }, (_, n) => ({ x: 8 + n * 15, y: 80, w: 10, d: 14 })),
    ...Array.from({ length: 4 }, (_, n) => ({ x: 136, y: 22 + n * 14, w: 14, d: 10 })),
  ];
  // Le couloir : un L, le long des lits.
  const path = [[10, 70], [124, 70], [124, 8]];
  const legs = path.slice(1).map((p, n) => Math.hypot(p[0] - path[n][0], p[1] - path[n][1]));
  const total = legs.reduce((a, b) => a + b, 0);
  const along = (s) => {
    let d = s * total;
    for (let n = 0; n < legs.length; n++) {
      if (d <= legs[n]) {
        const [a, b] = [path[n], path[n + 1]];
        const t = d / legs[n];
        return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];
      }
      d -= legs[n];
    }
    return path[path.length - 1];
  };

  // Fenêtres à meneaux sur les deux façades visibles.
  const windows = (z) => {
    let out = "";
    for (let x = 6; x + 10 <= W - 4; x += 13) {
      out += k.face([[x, D, z + 11], [x + 10, D, z + 11], [x + 10, D, z + 5], [x, D, z + 5]]);
      out += k.seg(k.iso(x + 5, D, z + 11), k.iso(x + 5, D, z + 5));
    }
    for (let y = 6; y + 10 <= D - 4; y += 13) {
      out += k.face([[W, y, z + 11], [W, y + 10, z + 11], [W, y + 10, z + 5], [W, y, z + 5]]);
      out += k.seg(k.iso(W, y + 5, z + 11), k.iso(W, y + 5, z + 5));
    }
    return out;
  };

  // Le fond de chaque étage : quatre salles séparées par des cloisons, une porte sur le couloir, et la cage d'ascenseur.
  const ROOM = [3, 31, 59, 87, 115];
  const CORRIDOR_WALL = 62;
  const partitions = (zf) => {
    const t = 1.2, hw = 8, items = [];
    for (const x of ROOM.slice(1, 4)) items.push({ x, y: 3, z: zf, w: t, d: CORRIDOR_WALL - 3, h: hw });
    for (let n = 0; n < 4; n++) {
      const [a, b] = [ROOM[n], ROOM[n + 1]], c = (a + b) / 2;
      items.push({ x: a, y: CORRIDOR_WALL, z: zf, w: c - 5 - a, d: t, h: hw });
      items.push({ x: c + 5, y: CORRIDOR_WALL, z: zf, w: b - c - 5, d: t, h: hw });
    }
    return items.map((b) => ({ box: b, cls: "wall" }));
  };
  const core = (zf) => [{ box: { x: 132, y: 3, z: zf, w: 22, d: 15, h: 11 }, cls: "core" }];

  // L'équipement propre à chaque service, posé au centre des salles.
  const equipment = (i, zf) => {
    const out = [], cx = (n) => (ROOM[n] + ROOM[n + 1]) / 2, cy = 30;
    const add = (box, cls = "eq", r = 0) => out.push({ box: { ...box, z: zf, r }, cls });
    if (i === 0) {
      add({ x: cx(0) - 9, y: cy - 4, w: 18, d: 7, h: 5 }, "eq", 1);
      for (const n of [1, 2]) for (let row = 0; row < 3; row++) for (let c = 0; c < 4; c++)
        add({ x: cx(n) - 10 + c * 6, y: 14 + row * 12, w: 4, d: 4, h: 3 }, "eq", 1);
      add({ x: cx(3) - 4, y: cy - 9, w: 8, d: 18, h: 4 }, "eq", 1.5);
    } else if (i === 1) {
      for (const n of [0, 1, 2, 3]) {
        add({ x: cx(n) - 3, y: cy - 10, w: 6, d: 20, h: 13 }, "eq", 3);
        add({ x: cx(n) + 3, y: cy - 2.5, w: 9, d: 5, h: 5 }, "eq", 1);
      }
    } else if (i === 2) {
      for (const n of [0, 1, 2, 3]) {
        add({ x: cx(n) - 7, y: cy - 3, w: 14, d: 6, h: 5 }, "eq", 1);
        add({ x: cx(n) - 10, y: 8, w: 4, d: 4, h: 8 }, "eq", 1);
        add({ x: cx(n) + 6, y: 8, w: 5, d: 3, h: 6 }, "eq", 0.5);
      }
    } else {
      for (const n of [0, 1, 2, 3]) for (const dx of [-8, 3]) {
        add({ x: cx(n) + dx, y: 12, w: 6, d: 13, h: 4 }, "eq", 1.2);
        add({ x: cx(n) + dx, y: 27, w: 4, d: 3, h: 4 }, "eq", 0.5);
      }
    }
    return out;
  };
  const rings = (i, zf) => {
    if (i !== 1) return i === 2 ? [0, 1, 2, 3].map((n) => k.ring("z", [(ROOM[n] + ROOM[n + 1]) / 2, 30, zf], 11)).join("") : "";
    return [0, 1, 2, 3].map((n) => k.ring("x", [(ROOM[n] + ROOM[n + 1]) / 2 + 3, 30, zf + 6.5], 4.2)).join("");
  };

  let defs = "";
  const floors = FLOORS.map((f, i) => {
    const z = at(i, 0);
    const box = k.openBox({ x: 0, y: 0, z, w: W, d: D, h: H, wall: WALL, floor: FLOOR });
    const zf = box.inside.z;
    defs += `<clipPath id="cav-${i}"><path d="${box.rim}"/></clipPath>`;
    const statics = depthSort([...partitions(zf), ...core(zf), ...equipment(i, zf)], (it) => it.box)
      .map((it) => `<g class="${it.cls}">${solid(k.slab(it.box))}</g>`).join("");
    const coreDoor = k.face([[138, 18, zf + 8], [148, 18, zf + 8], [148, 18, zf], [138, 18, zf]]) + k.seg(k.iso(143, 18, zf + 8), k.iso(143, 18, zf));
    const bedSvg = beds.map((b, n) =>
      `<g class="bed" data-n="${n}">${solid(k.slab({ ...b, z: zf, h: 4, r: 1.2 }))}<path class="etch" d="${k.quad(b.x + 2, b.y + 2, b.w - 4, Math.min(4, b.d - 4), zf + 4)}"/></g>`).join("");
    const start = along(0);
    const patient = solid(k.cylinder({ x: start[0], y: start[1], z: zf, radius: 2.4, h: 6 }));
    const patients = Array.from({ length: 4 }, (_, n) => `<g class="pt" data-s="${(n * 0.27 + i * 0.13) % 1}" data-v="${0.05 + ((n + i) % 3) * 0.018}">${patient}</g>`).join("");
    return `<g class="floor" data-i="${i}">
      ${solid(box.outer)}
      <path class="etch" d="${windows(z)}"/>
      <g clip-path="url(#cav-${i})">
        <path class="right" d="${box.innerRight}"/><path class="left" d="${box.innerLeft}"/><path class="left" d="${box.floor}"/>
        <path class="edges" d="${box.innerEdges}"/>
        <path class="etch" d="${k.pathOf(path.map(([x, y]) => k.iso(x, y, zf)), false)}" stroke-dasharray="3 4"/>
        <path class="etch" d="${rings(i, zf)}"/>
        ${statics}<path class="etch" d="${coreDoor}"/>
        ${bedSvg}${patients}
      </g>
      <path class="rim" d="${box.rim}"/>
    </g>`;
  });

  // Les abords : la route, le parking, l'aire d'hélicoptère, une ambulance, l'auvent d'entrée et des arbres.
  const G = ground;
  let site = "";
  site += k.quad(G.x + 4, D + 22, G.w - 8, 14, 0);
  for (let x = G.x + 10; x < G.x + G.w - 10; x += 12) site += k.seg(k.iso(x, D + 29, 0), k.iso(x + 6, D + 29, 0));
  for (let n = 0; n < 5; n++) site += k.quad(W + 12, 12 + n * 9, 16, 7, 0) + k.quad(W + 32, 12 + n * 9, 16, 7, 0);
  site += k.ring("z", [W + 34, -8, 0], 9) + k.ring("z", [W + 34, -8, 0], 6);
  site += k.seg(k.iso(W + 31, -12, 0), k.iso(W + 31, -4, 0)) + k.seg(k.iso(W + 37, -12, 0), k.iso(W + 37, -4, 0)) + k.seg(k.iso(W + 31, -8, 0), k.iso(W + 37, -8, 0));
  const outside = depthSort([
    { box: { x: W + 12, y: 70, z: 0, w: 16, d: 8, h: 7, r: 1 }, cls: "eq" },
    { box: { x: W + 28, y: 70, z: 0, w: 6, d: 8, h: 5, r: 1 }, cls: "eq" },
  ], (it) => it.box).map((it) => `<g class="${it.cls}">${solid(k.slab(it.box))}</g>`).join("");
  const canopy = solid(k.slab({ x: 30, y: D, z: 10, w: 30, d: 12, h: 1.5 })) +
    [[31, D + 10.5], [58, D + 10.5]].map(([x, y]) => solid(k.cylinder({ x, y, z: 0, radius: 0.7, h: 10 }))).join("");

  const svg = `<svg class="iso" viewBox="0 0 ${frame.width} ${frame.height}" aria-hidden="true">
    <defs>${defs}</defs>
    <g class="ground">${solid(k.slab(ground))}<path class="etch" d="${site}"/>${outside}</g>
    ${floors.join("")}
    <g class="canopy">${canopy}</g>
  </svg>`;

  const holder = scene.querySelector(".building");
  holder.insertAdjacentHTML("afterbegin", svg);
  const svgEl = holder.querySelector("svg");
  holder.style.setProperty("--ar", (frame.width / frame.height).toFixed(4));
  const floorEls = [...svgEl.querySelectorAll(".floor")];
  const bedEls = floorEls.map((f) => [...f.querySelectorAll(".bed")]);
  const ptEls = floorEls.map((f) => [...f.querySelectorAll(".pt")].map((g) => ({ g, s: +g.dataset.s, v: +g.dataset.v })));

  // Les étiquettes, à droite de la pile, chacune au niveau de son étage.
  const tags = scene.querySelector(".tags");
  tags.innerHTML = FLOORS.map((f) => `<div class="tag"><i></i><b>${f.name}</b><span>${f.note}</span><em>0 / ${beds.length} lits</em></div>`).reverse().join("");
  const tagEls = [...tags.children].reverse();

  // Occupation : chaque lit change d'état de temps en temps, en partant d'une moitié occupée.
  const occ = bedEls.map((list) => list.map(() => Math.random() < 0.55));
  const paintBeds = () => bedEls.forEach((list, i) => {
    list.forEach((el, n) => el.classList.toggle("on", occ[i][n]));
    tagEls[i].querySelector("em").textContent = `${occ[i].filter(Boolean).length} / ${list.length} lits`;
  });
  paintBeds();
  setInterval(() => {
    if (!scene.classList.contains("live")) return;
    const i = Math.floor(Math.random() * occ.length), n = Math.floor(Math.random() * occ[i].length);
    occ[i][n] = !occ[i][n];
    paintBeds();
  }, 260);

  // Le défilement : p va de 0 à 1 sur toute la hauteur du hero, lissé pour rester fluide.
  const reduce = matchMedia("(prefers-reduced-motion: reduce)").matches;
  const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
  const ramp = (p, a, b) => clamp((p - a) / (b - a));
  const ease = (t) => t * t * (3 - 2 * t);
  const band = (p, a, b, f = 0.05) => Math.min(ramp(p, a - f, a), 1 - ramp(p, b, b + f));
  const steps = [...scene.querySelectorAll(".step")];
  let target = 0, p = 0, mx = 0, my = 0, tmx = 0, tmy = 0, last = performance.now();

  const read = () => {
    const r = scene.getBoundingClientRect();
    target = clamp(-r.top / (r.height - innerHeight));
  };
  addEventListener("scroll", read, { passive: true });
  addEventListener("resize", read);
  addEventListener("pointermove", (e) => { tmx = e.clientX / innerWidth - 0.5; tmy = e.clientY / innerHeight - 0.5; }, { passive: true });
  read();

  const frameLoop = (now) => {
    const dt = Math.min(0.05, (now - last) / 1000); last = now;
    p += (target - p) * (reduce ? 1 : 1 - Math.pow(0.0001, dt));
    mx += (tmx - mx) * 0.06; my += (tmy - my) * 0.06;

    const e = reduce ? 1 : ease(ramp(p, 0.14, 0.4)) * (1 - ease(ramp(p, 0.76, 0.9)));
    floorEls.forEach((el, i) => {
      const s = k.shift(0, 0, i * GAP * e);
      el.setAttribute("transform", `translate(${s.x} ${s.y})`);
    });
    scene.classList.toggle("live", e > 0.55);

    // Les patients avancent le long du couloir.
    ptEls.forEach((list, i) => list.forEach((pt) => {
      pt.s = (pt.s + pt.v * dt * (e > 0.3 ? 1 : 0.2)) % 1;
      const [x, y] = along(pt.s), [x0, y0] = along(0);
      const s = k.shift(x - x0, y - y0, 0);
      pt.g.setAttribute("transform", `translate(${s.x} ${s.y})`);
    }));

    // La caméra : le bâtiment monte depuis le bas, se pose à droite pendant qu'il est ouvert,
    // puis revient au centre, refermé et entier, pour finir posé.
    const wide = innerWidth > 960;
    const rise = ease(ramp(p, 0.06, 0.2));
    const side = wide ? ease(ramp(p, 0.14, 0.3)) * (1 - ease(ramp(p, 0.76, 0.9))) : 0;
    const room = Math.max(0, Math.min(innerWidth * 0.11, innerWidth - 300 - (innerWidth + holder.offsetWidth) / 2));
    // Refermé, le bâtiment n'occupe que le bas de son cadre : on le remonte d'autant pour le centrer.
    const lift = (1 - e) * holder.offsetHeight * 0.2 * rise;
    const settle = ease(ramp(p, 0.84, 1));
    holder.style.transform =
      `translate3d(${side * room}px, calc(${(1 - rise) * 30}vh - ${lift}px), 0) rotateX(${my * -6}deg) rotateY(${mx * 8}deg) scale(${0.82 + 0.18 * rise + 0.22 * settle})`;

    scene.style.setProperty("--p", p.toFixed(4));
    scene.style.setProperty("--mx", mx.toFixed(4));
    scene.style.setProperty("--my", my.toFixed(4));
    scene.style.setProperty("--intro", (1 - ease(ramp(p, 0.01, 0.08))).toFixed(3));

    steps.forEach((el, n) => {
      const [a, b] = [[0.22, 0.38], [0.42, 0.56], [0.6, 0.76]][n];
      const v = band(p, a, b);
      el.style.opacity = v;
      el.style.transform = `translate3d(0, ${(1 - v) * (p < a ? 24 : -24)}px, 0)`;
    });

    const show = ramp(e, 0.7, 1) * (wide ? 1 : 0);
    tags.style.opacity = show;
    const box = svgEl.getBoundingClientRect(), host = scene.querySelector(".sticky").getBoundingClientRect();
    const right = box.right - host.left;
    tagEls.forEach((tag, i) => {
      const z = at(i, e) + H * 0.55;
      const [ax, ay] = k.iso(W, D * 0.5, z);
      const sx = box.left - host.left + (ax / frame.width) * box.width;
      const sy = box.top - host.top + (ay / frame.height) * box.height;
      tag.style.transform = `translate3d(${right + 28}px, ${sy - 18}px, 0)`;
      tag.style.setProperty("--lead", `${right + 28 - sx}px`);
    });


    requestAnimationFrame(frameLoop);
  };
  requestAnimationFrame(frameLoop);
}
