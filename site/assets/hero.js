// Le hero : un hôpital isométrique qui s'ouvre étage par étage au défilement.
// Un lit cyan est un lit occupé ; les points cyan qui circulent sont les patients.
import { createIso, fit } from "/assets/iso.js?v=8";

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
  const ground = { x: -18, y: -18, z: -3, w: W + 36, d: D + 36, h: 3 };
  const at = (i, e) => i * H + i * GAP * e;
  const boxes = [ground, ...FLOORS.flatMap((_, i) => [0, 1].map((e) => ({ x: 0, y: 0, z: at(i, e), w: W, d: D, h: H })))];
  const frame = fit(boxes, { width: 820, pad: 24 });
  const k = createIso({ scale: frame.scale, origin: frame.origin });

  const solid = ({ left, right, edges, top }) =>
    `<path class="left" d="${left}"/><path class="right" d="${right}"/><path class="edges" d="${edges}"/><path class="top" d="${top}"/>`;

  // Les lits : une rangée le long de la façade gauche, une colonne le long de la façade droite.
  const beds = [
    ...Array.from({ length: 8 }, (_, n) => ({ x: 8 + n * 15, y: 80, w: 10, d: 14 })),
    ...Array.from({ length: 5 }, (_, n) => ({ x: 136, y: 8 + n * 15, w: 14, d: 10 })),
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

  const windows = (z) => {
    let out = "";
    for (let x = 8; x + 9 <= W - 6; x += 14) out += k.face([[x, D, z + 11], [x + 9, D, z + 11], [x + 9, D, z + 5], [x, D, z + 5]]);
    for (let y = 8; y + 9 <= D - 6; y += 14) out += k.face([[W, y, z + 11], [W, y + 9, z + 11], [W, y + 9, z + 5], [W, y, z + 5]]);
    return out;
  };

  let defs = "";
  const floors = FLOORS.map((f, i) => {
    const z = at(i, 0);
    const box = k.openBox({ x: 0, y: 0, z, w: W, d: D, h: H, wall: WALL, floor: FLOOR });
    const zf = box.inside.z;
    defs += `<clipPath id="cav-${i}"><path d="${box.rim}"/></clipPath>`;
    // Les chambres du fond, en traits gravés sur le sol.
    let rooms = "";
    for (let x = 8; x < 118; x += 22) rooms += k.quad(x, 8, 18, 22, zf) + k.quad(x, 36, 18, 24, zf);
    const bedSvg = beds.map((b, n) =>
      `<g class="bed" data-n="${n}">${solid(k.slab({ ...b, z: zf, h: 4, r: 1.2 }))}<path class="etch" d="${k.quad(b.x + 2, b.y + 2, b.w - 4, Math.min(4, b.d - 4), zf + 4)}"/></g>`).join("");
    const start = along(0);
    const patient = solid(k.cylinder({ x: start[0], y: start[1], z: zf, radius: 2.6, h: 6 }));
    const patients = Array.from({ length: 4 }, (_, n) => `<g class="pt" data-s="${(n * 0.27 + i * 0.13) % 1}" data-v="${0.05 + ((n + i) % 3) * 0.018}">${patient}</g>`).join("");
    return `<g class="floor" data-i="${i}">
      ${solid(box.outer)}
      <path class="etch" d="${windows(z)}"/>
      <g clip-path="url(#cav-${i})">
        <path class="right" d="${box.innerRight}"/><path class="left" d="${box.innerLeft}"/><path class="left" d="${box.floor}"/>
        <path class="edges" d="${box.innerEdges}"/><path class="etch" d="${rooms}"/>
        <path class="etch" d="${k.pathOf(path.map(([x, y]) => k.iso(x, y, zf)), false)}" stroke-dasharray="3 4"/>
        ${bedSvg}${patients}
      </g>
      <path class="rim" d="${box.rim}"/>
    </g>`;
  });

  const svg = `<svg class="iso" viewBox="0 0 ${frame.width} ${frame.height}" aria-hidden="true">
    <defs>${defs}</defs>
    <g class="ground">${solid(k.slab(ground))}
      <path class="etch" d="${k.quad(-12, D + 4, W + 24, 10, 0)}"/>
      <path class="etch" d="${k.ring("z", [W + 9, -9, 0], 6)}${k.ring("z", [W + 9, -9, 0], 3)}"/>
    </g>
    ${floors.join("")}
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
  const chips = [...scene.querySelectorAll("[data-depth]")];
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

    const e = reduce ? 1 : ease(ramp(p, 0.14, 0.42)) * (1 - ease(ramp(p, 0.8, 0.95)));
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

    // La caméra : le bâtiment monte depuis le bas, se pose à droite, puis plonge en avant.
    const wide = innerWidth > 960;
    const rise = ease(ramp(p, 0, 0.16));
    const dive = ease(ramp(p, 0.86, 1));
    const side = wide ? ease(ramp(p, 0.14, 0.3)) * (1 - ease(ramp(p, 0.82, 0.92))) : 0;
    const scale = 0.82 + 0.18 * rise + 1.1 * dive;
    // Décalé à droite, sans jamais pousser les étiquettes hors de l'écran.
    const room = Math.max(0, Math.min(innerWidth * 0.11, innerWidth - 300 - (innerWidth + holder.offsetWidth) / 2));
    holder.style.transform =
      `translate3d(${side * room}px, ${(1 - rise) * 30 - dive * 8}vh, 0) rotateX(${my * -6}deg) rotateY(${mx * 8}deg) scale(${scale})`;
    holder.style.opacity = 1 - ramp(p, 0.93, 1);

    scene.style.setProperty("--p", p.toFixed(4));
    scene.style.setProperty("--mx", mx.toFixed(4));
    scene.style.setProperty("--my", my.toFixed(4));
    scene.style.setProperty("--intro", (1 - ease(ramp(p, 0.04, 0.16))).toFixed(3));

    steps.forEach((el, n) => {
      const [a, b] = [[0.24, 0.42], [0.46, 0.62], [0.66, 0.84]][n];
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

    chips.forEach((c) => {
      const d = +c.dataset.depth;
      c.style.transform = `translate3d(${mx * d * -40}px, ${(0.5 - p) * d * 900 + my * d * -30}px, 0)`;
    });

    requestAnimationFrame(frameLoop);
  };
  requestAnimationFrame(frameLoop);
}
