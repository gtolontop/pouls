// L'accueil : le menu du mobile, le titre ajusté, puis l'urgence simulée du hero, en boucle.
import { createIso } from "/assets/iso.js";

{
  // Le menu déroulant du mobile.
  const bar = document.querySelector(".bar"), mb = bar.querySelector(".menu-btn");
  if (location.hash === "#menu") bar.classList.add("open");
  mb.addEventListener("click", () => mb.setAttribute("aria-expanded", bar.classList.toggle("open")));
  for (const a of bar.querySelectorAll(".drop a")) a.addEventListener("click", () => { bar.classList.remove("open"); mb.setAttribute("aria-expanded", false); });

  // Titre et description : deux lignes chacun. La plus longue remplit exactement sa colonne,
  // l'autre est élargie par l'espacement des lettres, pas par des trous entre les mots.
  const fit = () => {
    for (const box of document.querySelectorAll(".fit")) {
      const lines = [...box.children];
      lines.forEach((l) => (l.style.letterSpacing = ""));
      box.style.fontSize = "100px";
      const width = () => lines.map((l) => l.getBoundingClientRect().width);
      const W = box.clientWidth, w = Math.max(...width());
      box.style.fontSize = (99.5 * W / w).toFixed(2) + "px";
      const ws = width();
      lines.forEach((l, i) => {
        const base = parseFloat(getComputedStyle(l).letterSpacing) || 0;
        l.style.letterSpacing = (base + (W * .995 - ws[i]) / l.textContent.length).toFixed(3) + "px";
      });
    }
  };

  // L'urgence en boucle, en isométrie : des patients arrivent, attendent assis (rouge), suivent le
  // couloir jusqu'à un lit libre, sont soignés (lit cyan), repartent. Toutes les 10 s, on bascule
  // entre aujourd'hui et le scénario à 4 lits de plus : la file se vide.
  // Le cadre est une fenêtre sur un étage plus grand que lui : le plan est dessiné à l'échelle de
  // l'écran, centré sur l'accueil et les box, et ce qui dépasse est rogné. Sur un cadre large le
  // service s'étale de gauche à droite ; sur un cadre haut (mobile), de haut en bas.
  const NS = "http://www.w3.org/2000/svg";
  const app = document.querySelector(".app"), svg = app.querySelector(".plan svg"), plan = app.querySelector(".plan");
  const el = (tag, attrs = {}, parent) => { const e = document.createElementNS(NS, tag); for (const k in attrs) e.setAttribute(k, attrs[k]); if (parent) parent.appendChild(e); return e; };
  const seg = app.querySelector(".seg"), segS = [...seg.querySelectorAll("span")];
  const kpi = app.querySelector(".kpi"), delta = app.querySelector(".delta");
  const qEl = app.querySelector(".q"), occEl = app.querySelector(".occ"), clockEl = app.querySelector(".clock"), prog = app.querySelector(".prog i");
  const hud = { q: "", occ: "", clock: "" };
  const warm = Math.max(0, Math.min(120, +(new URLSearchParams(location.search).get("t") || 5) || 0));

  const COS = Math.cos(Math.PI / 6);
  const H = 6, T = 1.6, TF = 2.6;      // murs : hauteur, épaisseur des cloisons et des façades
  const R = 2.2, SEAT_H = 2.4, BED_H = 3.2; // rayon d'un patient, hauteur d'assise et de lit
  const r2 = (v) => Math.round(v * 100) / 100;

  let k, sc, W = 0, Hh = 0, L, beds = [], seats = [], pts = [], st = [], solids, figure, origin, ambG, gurG, amb = null, gur = null, nextAmb = 6;
  let mode = 0, modeT = 0, nextArrival = 0, nextCall = 0, t = 0, shown = "", shownD = "", seq = 0, waitAvg = 60, ref = 60, first = true;

  const build = () => {
    const rc = plan.getBoundingClientRect(), bw = Math.round(rc.width), bh = Math.round(rc.height);
    if (bw < 60 || bh < 60) return;
    W = bw; Hh = bh;
    plan.classList.add("still"); // rien ne s'anime pendant qu'on reconstruit : la scène apparaît dans son état
    // La caméra : l'échelle qui fait tenir la zone d'action (U de part et d'autre, V en haut et en bas), bornée.
    const tall = W / Hh < 1.25;
    const cam = tall ? { U: 104, V: 190, u: 5, v: -8 } : { U: 210, V: 146, u: -10, v: 6 };
    sc = Math.max(1.6, Math.min(3.8, W / (2 * COS * cam.U), Hh / cam.V));
    k = createIso({ scale: sc, origin: [W / 2 - cam.u * COS * sc, Hh / 2 - cam.v * sc / 2] });
    origin = k.iso(0, 0, 0);

    svg.replaceChildren();
    svg.setAttribute("viewBox", `0 0 ${W} ${Hh}`);
    const ground = el("g", { class: "ground" }, svg);

    /* ---------- Les outils de dessin ---------- */
    const P = (cls, d, parent) => el("path", { class: cls, d }, parent);
    const solid = (g, f) => { P("left", f.left, g); P("right", f.right, g); P("edges", f.edges, g); P("top", f.top, g); return g; };
    const bx = (x, y, w, d, h, z = 0, r = 0) => ({ x: r2(x), y: r2(y), z, w: r2(w), d: r2(d), h, r });
    const bbOf = ({ x, y, z, w, d, h }) => [k.iso(x, y + d, z)[0], k.iso(x, y, z + h)[1], k.iso(x + w, y, z)[0], k.iso(x + w, y + d, z)[1]];
    const M = 30;
    const vis = (b) => { const q = bbOf(b); return q[2] > -M && q[0] < W + M && q[3] > -M && q[1] < Hh + M; };
    const s3 = (a, b) => k.seg(k.iso(...a), k.iso(...b));
    const poly = (p, z = 0, close = false) => k.pathOf(p.map(([x, y]) => k.iso(x, y, z)), close);
    const fY = (x0, x1, y, z0, z1) => k.face([[x0, y, z1], [x1, y, z1], [x1, y, z0], [x0, y, z0]]); // un rectangle sur une face tournée vers +y
    const fX = (x, y0, y1, z0, z1) => k.face([[x, y0, z1], [x, y1, z1], [x, y1, z0], [x, y0, z0]]); // idem vers +x
    const sl = (g, x, y, w, d, h, z = 0, r = 0) => solid(g, k.slab(bx(x, y, w, d, h, z, r)));
    const cyl = (g, x, y, radius, h, z = 0) => solid(g, k.cylinder({ x, y, z, radius, h }));

    // Tout ce qui a un volume passe par G : hors cadre, il n'est pas dessiné ; dans le cadre, il sera trié.
    const items = [];
    const G = (cls, box, fn, keep) => { if (!keep && !vis(box)) return null; const g = el("g", { class: cls }); fn(g); items.push({ el: g, box }); return g; };
    const S = (cls, x, y, w, d, h, z = 0, r = 0) => { const b = bx(x, y, w, d, h, z, r); return G(cls, b, (g) => solid(g, k.slab(b))); };
    const C = (cls, x, y, radius, h, z = 0) => G(cls, bx(x - radius, y - radius, 2 * radius, 2 * radius, h, z), (g) => cyl(g, x, y, radius, h, z));
    const floor = (cls, x, y, w, d) => P("fl " + cls, k.quad(x, y, w, d, 0), ground);
    const mark = (cls, d) => P(cls, d, ground);

    // Un patient : un pion, dessiné une fois à l'origine du monde puis déplacé.
    figure = el("g");
    cyl(figure, 0, 0, R, 5.2);
    { const [hx, hy] = k.iso(0, 0, 7.3); el("circle", { class: "top", cx: r2(hx), cy: r2(hy), r: r2(2 * sc) }, figure); }
    { // La bulle « ! » du patient qui attend trop : un repère de jeu, au-dessus de la tête.
      const [bx0, by0] = k.iso(0, 0, 7.3), bub = el("g", { class: "bub" }, figure), hb = 13;
      el("rect", { x: r2(bx0 - 6), y: r2(by0 - 2 * sc - 4 - hb), width: 12, height: hb }, bub);
      const tx = el("text", { x: r2(bx0), y: r2(by0 - 2 * sc - 7.5) }, bub); tx.textContent = "!";
    }
    const staff = (x, y) => G("pt staff", bx(x - R, y - R, 2 * R, 2 * R, 9), (g) => {
      const f = figure.cloneNode(true), s = k.shift(x, y, 0); f.setAttribute("transform", `translate(${s.x} ${s.y})`); g.appendChild(f);
    });

    /* ---------- Les murs ---------- */
    // Un mur suit un axe, percé de portes [centre, largeur].
    const walls = [];
    const wall = (x0, y0, x1, y1, gaps = [], th = T) => {
      const ax = y0 === y1, a1 = ax ? x1 : y1, f = ax ? y0 : x0;
      let u = (ax ? x0 : y0) - th / 2;
      const cuts = gaps.map(([c, w]) => [c - w / 2, c + w / 2]).sort((a, b) => a[0] - b[0]);
      for (const [g0, g1] of [...cuts, [a1 + th / 2, 0]]) {
        if (g0 - u > .2) { const b = ax ? bx(u, f - th / 2, g0 - u, th, H) : bx(f - th / 2, u, th, g0 - u, H); if (vis(b)) walls.push(b); }
        u = g1;
      }
    };
    // Une porte coulissante vitrée, rangée contre le mur, du côté qu'on voit.
    const slide = (ax, f, from, len = 11.5) => (ax ? S("glass", from, f + T / 2, len, .6, H - 1.2) : S("glass", f + T / 2, from, .6, len, H - 1.2));

    /* ---------- Le mobilier ---------- */
    // Un banc de trois places, dossier au fond : rend le centre de chaque assise.
    const bench = (x, c, n = 3) => {
      const w = n * 6.2 + .4;
      G("seat", bx(x, c - 2.8, w, 5.6, SEAT_H), (g) => {
        sl(g, x, c - 2.8, w, 5.6, SEAT_H, 0, .7);
        let d = ""; for (let i = 1; i < n; i++) d += s3([x + .2 + i * 6.2, c - 2.6, SEAT_H], [x + .2 + i * 6.2, c + 2.6, SEAT_H]);
        P("etch", d, g);
      });
      S("seat", x, c - 3.9, w, 1.1, 5.4, 0, .4);
      return Array.from({ length: n }, (_, i) => [r2(x + 3.3 + i * 6.2), c]);
    };
    const screen = (x, y, z, ax = true) => (ax ? S("scr", x - 1.9, y - .3, 3.8, .6, 2.7, z + .5, .2) : S("scr", x - .3, y - 1.9, .6, 3.8, 2.7, z + .5, .2));
    const stool = (x, y, cls = "eq") => C(cls, x, y, 1.5, 2.4);
    const plant = (x, y) => G("plant", bx(x - 2.6, y - 2.6, 5.2, 5.2, 8), (g) => { cyl(el("g", { class: "pot" }, g), x, y, 1.7, 2.6); cyl(g, x, y, 2.7, 2.6, 2.6); cyl(g, x, y, 1.8, 2.2, 5.2); });
    const cabinet = (x, y, w, d, cls = "eq", sink = true, h = 4.4) => G(cls, bx(x, y, w, d, h), (g) => {
      sl(g, x, y, w, d, h, 0, .3);
      P("etch", w >= d
        ? s3([x + .7, y + d, h / 2], [x + w - .7, y + d, h / 2]) + s3([x + w / 2, y + d, .5], [x + w / 2, y + d, h - .5])
        : s3([x + w, y + .7, h / 2], [x + w, y + d - .7, h / 2]) + s3([x + w, y + d / 2, .5], [x + w, y + d / 2, h - .5]), g);
      if (sink) P("etch", w >= d ? k.outline(x + 1, y + .9, w / 2 - 1.4, d - 1.8, .8, h) : k.outline(x + .9, y + 1, w - 1.8, d / 2 - 1.4, .8, h), g);
    });
    const shelf = (x, y, w, d, h = 5.6) => G("eq", bx(x, y, w, d, h), (g) => {
      sl(g, x, y, w, d, h, 0, .2);
      let e = "";
      for (const z of [h / 3, 2 * h / 3]) e += w >= d ? s3([x + .4, y + d, z], [x + w - .4, y + d, z]) : s3([x + w, y + .4, z], [x + w, y + d - .4, z]);
      const n = Math.round(Math.max(w, d) / 6);
      for (let i = 1; i < n; i++) e += w >= d ? s3([x + i * w / n, y + d, .3], [x + i * w / n, y + d, h - .3]) : s3([x + w, y + i * d / n, .3], [x + w, y + i * d / n, h - .3]);
      P("etch", e, g);
    });
    const ivPole = (x, y, cls = "eq") => G(cls, bx(x - 1.3, y - 1.3, 2.6, 2.6, 11.4), (g) => {
      P("edges", k.ring("z", [x, y, 0], 1.3, 14) + s3([x, y, 0], [x, y, 11]) + s3([x - 1.5, y, 11], [x + 1.5, y, 11]), g);
      P("bag", fY(x + .5, x + 2.3, y, 7.6, 10.5), g);
      P("edges", s3([x + 1.4, y, 7.6], [x + 1.4, y, 5.2]), g);
    });
    const monitor = (x, y, cls = "eq") => G(cls, bx(x - 2.5, y - 1.2, 5, 2.4, 9.4), (g) => {
      P("edges", k.ring("z", [x, y, 0], 1.2, 14) + s3([x, y, 0], [x, y, 5.6]), g);
      sl(el("g", { class: "scr" }, g), x - 2.5, y - .4, 5, .8, 3.6, 5.6, .2);
      P("ecg", k.pathOf([[-1.9, 7.2], [-1, 7.2], [-.6, 8.4], [-.1, 6.3], [.4, 7.7], [.8, 7.2], [1.9, 7.2]].map(([dx, z]) => k.iso(x + dx, y + .4, z)), false), g);
    });
    // Un lit, tête au fond (vers -y) : cadre, matelas, oreiller, et le patient couché qui apparaît quand il est pris.
    const bedUnit = (x, y, cls = "") => {
      const g = el("g", { class: "bed" + cls });
      sl(g, x, y - 1, 9, 1, 5.4, 0, .3);
      sl(g, x, y, 9, 19, BED_H, 0, 1);
      P("etch", k.outline(x + .9, y + .9, 7.2, 17.2, .8, BED_H) + s3([x + .9, y + 8.2, BED_H], [x + 8.1, y + 8.2, BED_H]), g);
      sl(g, x + 1.7, y + 1.5, 5.6, 3.6, .7, BED_H, 1);
      const body = el("g", { class: "body" }, g);
      sl(body, x + 1.3, y + 6.4, 6.4, 11.4, 1.5, BED_H, 1.4);
      cyl(body, x + 4.5, y + 3.3, 1.9, 1.6, BED_H + .7);
      items.push({ el: g, box: bx(x, y - 1, 9, 20, 5.4) });
      g.c = [x + 4.5, y + 10.5]; // là où le patient s'allonge
      return g;
    };
    // Une pièce de décor, meublée contre ses murs du fond.
    const decor = (x, y, w, d, v) => {
      if (!vis(bx(x, y, w, d, H))) return;
      if (v === 0) { // bureau
        S("eq", x + 5, y + 6, 15, 6, 3.6, 0, .3); screen(x + 12, y + 8, 3.6); stool(x + 12, y + 16); shelf(x + 1.2, y + 18, 4, Math.min(18, d - 22));
      } else if (v === 1) { // réserve
        shelf(x + 3, y + 1.2, w - 8, 4); shelf(x + 1.2, y + 9, 4, d - 16); S("eq", x + w - 16, y + 12, 7, 6, 4, 0, .3); S("eq", x + w - 18, y + 22, 5, 5, 3, 0, .3);
      } else if (v === 2) { // salle de repos
        C("eq", x + w / 2, y + d / 2 - 2, 5.5, 3.4); stool(x + w / 2 - 9, y + d / 2 - 2); stool(x + w / 2 + 2, y + d / 2 + 7); stool(x + w / 2 + 2, y + d / 2 - 11); cabinet(x + 4, y + 1.2, 16, 4.6);
      } else { // chambre à deux lits
        for (const dx of [5, w - 16]) { bedUnit(x + dx, y + 2.8, " dim"); }
        cabinet(x + w / 2 - 5, y + 1.2, 10, 4.6, "eq", false);
      }
    };
    const lift = (x, y, w, d, south) => { // deux cages et leurs portes, côté sud ou côté est
      floor("core", x, y, w, d);
      for (const i of [0, 1]) {
        const [cx, cy, cw, cd] = south ? [x + 4 + i * (w / 2 - 1), y + 5, w / 2 - 7, d - 12] : [x + 5, y + 4 + i * (d / 2 - 1), w - 12, d / 2 - 7];
        mark("etch", k.quad(cx, cy, cw, cd, 0) + s3([cx, cy, 0], [cx + cw, cy + cd, 0]) + s3([cx + cw, cy, 0], [cx, cy + cd, 0]));
        const [a, b] = south ? [cx + cw / 2 - 6, cx + cw / 2 + 6] : [cy + cd / 2 - 6, cy + cd / 2 + 6], f = (south ? y + d : x + w) + T / 2;
        G("lift", south ? bx(a, f, 12, .1, 5) : bx(f, a, .1, 12, 5), (g) => {
          P("door", south ? fY(a, b, f, 0, 4.8) : fX(f, a, b, 0, 4.8), g);
          P("edges", south ? s3([(a + b) / 2, f, 0], [(a + b) / 2, f, 4.8]) : s3([f, (a + b) / 2, 0], [f, (a + b) / 2, 4.8]), g);
        });
      }
    };
    const ambShape = (g, x, y, ax) => {
      if (ax) {
        sl(g, x, y, 18, 11, 8.4, 1.2, 1); sl(g, x + 18, y, 9, 11, 5.6, 1.2, 1.8);
        P("band", fY(x + .8, x + 17.4, y + 11, 4.2, 5.6), g);
        P("wheel", k.ring("y", [x + 5, y + 11, 1.7], 1.7, 16) + k.ring("y", [x + 22, y + 11, 1.7], 1.7, 16), g);
        P("cross", fY(x + 8, x + 10, y + 11, 6.2, 8.8) + fY(x + 7.3, x + 10.7, y + 11, 7, 8), g);
        sl(el("g", { class: "lamp" }, g), x + 14, y + 3, 2, 5, .9, 9.6, .4);
      } else {
        sl(g, x, y, 11, 18, 8.4, 1.2, 1); sl(g, x, y + 18, 11, 9, 5.6, 1.2, 1.8);
        P("band", fX(x + 11, y + .8, y + 17.4, 4.2, 5.6), g);
        P("wheel", k.ring("x", [x + 11, y + 5, 1.7], 1.7, 16) + k.ring("x", [x + 11, y + 22, 1.7], 1.7, 16), g);
        P("cross", fX(x + 11, y + 8, y + 10, 6.2, 8.8) + fX(x + 11, y + 7.3, y + 10.7, 7, 8), g);
        sl(el("g", { class: "lamp" }, g), x + 3, y + 14, 5, 2, .9, 9.6, .4);
      }
      return g;
    };
    // Un brancard poussé par un ambulancier, dans le sens de la marche ; avec ou sans patient allongé.
    const gurney = (dir, full) => {
      const g = el("g", { class: "gur" }), ax = dir[1] === "x", s = dir[0] === "+" ? 1 : -1;
      const B = (u0, v0, lu, lv, h, z, r, gg = g) => (ax ? sl(gg, u0, v0, lu, lv, h, z, r) : sl(gg, v0, u0, lv, lu, h, z, r));
      const medic = () => { const w = el("g", { class: "pt staff" }, g), f = figure.cloneNode(true), sh = ax ? k.shift(-9 * s, 0, 0) : k.shift(0, -9 * s, 0); f.setAttribute("transform", `translate(${sh.x} ${sh.y})`); w.appendChild(f); };
      const head = () => { const hg = el("g", { class: "lay" }, g); ax ? cyl(hg, 4.4 * s, 0, 1.5, 1.4, 3.3) : cyl(hg, 0, 4.4 * s, 1.5, 1.4, 3.3); };
      const torso = () => B(s > 0 ? -5.4 : -2.6, -1.9, 8, 3.8, 1.3, 3.3, 1, el("g", { class: "lay" }, g));
      if (s > 0) medic();
      B(-5, -1.2, 10, 2.4, 2, .4, .2, el("g", { class: "legs" }, g));
      B(-6.5, -2.6, 13, 5.2, .8, 2.5, .5);
      if (full) { if (s > 0) { torso(); head(); } else { head(); torso(); } }
      if (s < 0) medic();
      return g;
    };
    const tree = (x, y) => G("tree", bx(x - 4.2, y - 4.2, 8.4, 8.4, 14), (g) => { cyl(el("g", { class: "pot" }, g), x, y, .9, 5); cyl(g, x, y, 4.2, 5, 5); cyl(g, x, y, 2.8, 3.4, 10); });

    // Les abords : trottoir, chaussée et arbres tout autour du bâtiment ; rien n'y gêne les portes.
    const site = (X0, Y0, X1, Y1, clear) => {
      const o = 34, rw = 46, e = 420;
      mark("fl road", k.quad(X0 - o - rw, Y0 - e, rw, Y1 - Y0 + 2 * e, 0) + k.quad(X0 - e, Y0 - o - rw, X1 - X0 + 2 * e, rw, 0) + k.quad(X0 - e, Y1 + o, X1 - X0 + 2 * e, rw, 0) + k.quad(X1 + o, Y0 - e, rw, Y1 - Y0 + 2 * e, 0));
      mark("lane", s3([X0 - o - rw / 2, Y0 - e, 0], [X0 - o - rw / 2, Y1 + e, 0]) + s3([X0 - e, Y0 - o - rw / 2, 0], [X1 + e, Y0 - o - rw / 2, 0]) + s3([X0 - e, Y1 + o + rw / 2, 0], [X1 + e, Y1 + o + rw / 2, 0]) + s3([X1 + o + rw / 2, Y0 - e, 0], [X1 + o + rw / 2, Y1 + e, 0]));
      let pave = "";
      for (let x = X0 - 24; x <= X1 + 24; x += 12) pave += s3([x, Y0 - o, 0], [x, Y0, 0]) + s3([x, Y1, 0], [x, Y1 + o, 0]);
      for (let y = Y0 - 24; y <= Y1 + 24; y += 12) pave += s3([X0 - o, y, 0], [X0, y, 0]) + s3([X1, y, 0], [X1 + o, y, 0]);
      mark("grid", pave);
      mark("kerb", poly([[X0 - o, Y0 - o], [X1 + o, Y0 - o], [X1 + o, Y1 + o], [X0 - o, Y1 + o]], 0, true));
      const free = (x, y) => clear.every(([cx, cy, r]) => Math.hypot(x - cx, y - cy) > r);
      for (let x = X0 - 20; x <= X1 + 20; x += 38) { if (free(x, Y0 - 22)) tree(x, Y0 - 22); if (free(x, Y1 + 22)) tree(x, Y1 + 22); }
      for (let y = Y0 + 18; y <= Y1 - 10; y += 38) { if (free(X0 - 22, y)) tree(X0 - 22, y); if (free(X1 + 22, y)) tree(X1 + 22, y); }
    };
    // Le carrelage : une trame sur tout le bâtiment.
    const tiles = (X0, Y0, X1, Y1) => {
      let d = "";
      for (let x = X0 + 12; x < X1; x += 12) d += s3([x, Y0, 0], [x, Y1, 0]);
      for (let y = Y0 + 12; y < Y1; y += 12) d += s3([X0, y, 0], [X1, y, 0]);
      mark("grid", d);
    };
    const zebra = (x, y, w, d, ax) => { let s = ""; if (ax) for (let u = x + 2; u < x + w - 2; u += 6) s += k.quad(u, y, 3, d, 0); else for (let u = y + 2; u < y + d - 2; u += 6) s += k.quad(x, u, w, 3, 0); mark("zebra", s); };

    seats = []; beds = [];
    const bed = (g, extra, inn, out) => beds.push({ g, extra, who: null, inn, out });

    /* ---------- Le plan large : l'accueil à gauche, les box à droite, autour d'un carrefour ---------- */
    const wideL = () => {
      const X0 = -104, Y0 = -150, X1 = 236, Y1 = 174;
      site(X0, Y0, X1, Y1, [[X0 - 22, 58, 34], [X0 - 22, 0, 20], [0, Y0 - 22, 18], [0, Y1 + 22, 18]]);
      zebra(X0 - 80, 50, 46, 16, false);
      mark("bay", k.quad(X0 - 30, 12, 15, 32, 0));
      for (const y of [44, 72, -12, 12]) C("eq", X0 - 8, y, .9, 3.2);

      floor("in", X0, Y0, X1 - X0, Y1 - Y0);
      floor("cor", X0, -12, X1 - X0, 24); floor("cor", -12, Y0, 24, Y1 - Y0); floor("cor", 12, 104, X1 - 12, 24);
      floor("wai", X0, 12, 92, 92);
      floor("extra", 12, 12, 88, 46);
      tiles(X0, Y0, X1, Y1);
      mark("flow", poly([[X0 + 4, 58], [-36, 58], [-36, 0], [228, 0]]) + poly([[0, 0], [0, Y0 + 6]]));
      mark("etch", k.outline(X0 + 3, 50, 9, 16, 1, 0) + k.outline(X0 + 3, -7, 7, 14, 1, 0));

      // Façades, puis cloisons quartier par quartier.
      wall(X0, Y0, X0, Y1, [[0, 16], [58, 20]], TF); wall(X0, Y0, X1, Y0, [[0, 14]], TF); wall(X0, Y1, X1, Y1, [[0, 14]], TF); wall(X1, Y0, X1, Y1, [], TF);
      wall(X0, 12, -44, 12); wall(-12, 44, -12, Y1, [[139, 12]]); wall(X0, 104, -12, 104, [[-81, 10], [-35, 10]]); wall(-58, 104, -58, Y1);
      wall(X0, -58, -12, -58); wall(-58, Y0, -58, -12, [[-81, 10], [-127, 10]]); wall(X0, -12, -58, -12, [[-81, 12]]); wall(X0, -104, -12, -104); wall(-12, Y0, -12, -58, [[-127, 12]]);
      wall(12, -12, X1, -12, [[34, 12], [68, 12], [102, 12], [136, 12], [190, 12]]); wall(12, -58, X1, -58);
      for (const x of [46, 80, 114, 148]) wall(x, -58, x, -12);
      wall(12, Y0, 12, -12, [[-65, 11], [-99, 11]]); wall(12, -92, 58, -92); wall(12, -126, 58, -126); wall(58, Y0, 58, -58); wall(160, Y0, 160, -58, [[-104, 12]]);
      wall(12, 12, X1, 12, [[24, 12], [123, 12], [190, 12]]); wall(12, 12, 12, Y1, [[81, 12], [116, 20]]); wall(12, 58, X1, 58); wall(100, 12, 100, 58); wall(146, 12, 146, 58);
      wall(12, 104, X1, 104, [[81, 12], [127, 12], [173, 12], [216, 12]]); wall(12, 128, X1, 128, [[35, 12], [81, 12], [127, 12], [173, 12], [216, 12]]);
      for (const x of [58, 104, 150, 196]) { wall(x, 58, x, 104); wall(x, 128, x, Y1); }

      // L'accueil : portes vitrées, banque d'accueil, bancs.
      S("glass", X0 - .3, 48, .6, 6, H - .8); S("glass", X0 - .3, 62, .6, 6, H - .8);
      S("glass", X0 - .3, -8, .6, 4.5, H - .8); S("glass", X0 - .3, 3.5, .6, 4.5, H - .8);
      S("eq", -98, 19, 26, 5, 4.2, 0, .4); screen(-91, 21.4, 4.2); screen(-80, 21.4, 4.2); staff(-86, 15.6);
      S("scr", -64, 12.9, 12, .5, 3, 2.2, .1);
      plant(-48.5, 17); plant(-17, 49.5); plant(-99, 99);
      for (const c of [34, 46, 70, 84]) for (const x0 of [-97, -62]) bench(x0, c).forEach(([sx], i) => {
        const fy = c + 5.4, ax = x0 === -97 || i === 0 ? -70 : -36;
        seats.push({ at: [sx, c], who: null,
          inn: [[-98, 58], [ax, 58], [ax, fy], [sx, fy], [sx, c]],
          out: ax === -70 ? [[sx, fy], [-70, fy], [-70, 58], [-36, 58], [-34, 30]] : [[sx, fy], [-36, fy], [-34, 30]] });
      });
      decor(X0, 104, 46, 70, 1); decor(-58, 104, 46, 70, 2);

      // Le poste de soins, au carrefour ; le tri ; les ascenseurs.
      S("eq", -54, -19, 40, 5, 4.2, 0, .4); S("eq", -19, -54, 5, 35, 4.2, 0, .4);
      screen(-45, -16.6, 4.2); screen(-32, -16.6, 4.2); screen(-16.6, -40, 4.2, false);
      staff(-37, -27); staff(-27, -42); stool(-46, -30); shelf(-56, -57, 26, 4); S("eq", -53, -44, 6, 9, 4, 0, .5);
      S("eq", -98, -52, 14, 6, 3.6, 0, .3); screen(-91, -50, 3.6); stool(-91, -42); bedUnit(-72, -55.2, " dim"); slide(true, -12, -75);
      lift(-58, -104, 46, 46, false);
      decor(X0, -104, 46, 46, 0); decor(X0, Y0, 46, 46, 0); decor(-58, Y0, 46, 46, 2);

      // Les box. Rangée du couloir principal, porte au sud.
      for (let i = 0; i < 4; i++) {
        const x0 = 12 + 34 * i, g = bedUnit(x0 + 5, -56);
        ivPole(x0 + 2.7, -54.4); monitor(x0 + 16.8, -54.6); cabinet(x0 + 21.5, -57, 10, 4.6); stool(x0 + 27, -40);
        mark("rail", poly([[x0 + 19.6, -57], [x0 + 19.6, -32], [x0 + 1, -32]]));
        slide(true, -12, x0 + 4.5);
        bed(g, false, [[-22, 0, 1], [x0 + 22, 0, 2], [x0 + 22, -12], [x0 + 22, -30], [x0 + 17, -44]], [[x0 + 22, -30], [x0 + 22, -12], [x0 + 22, 0, 2]]);
      }
      // Les box du couloir transversal, porte à l'ouest.
      for (let j = 0; j < 2; j++) {
        const y0 = -92 - 34 * j, yd = y0 + 27, g = bedUnit(30, y0 + 2.8);
        ivPole(27.6, y0 + 4.4); monitor(41.8, y0 + 4.2); cabinet(46.5, y0 + 1.8, 10, 4.6); stool(50, y0 + 16);
        mark("rail", poly([[44.6, y0 + 1], [44.6, y0 + 24.5], [26, y0 + 24.5]]));
        slide(false, 12, yd - 17);
        bed(g, false, [[-22, 0, 1], [0, 0, 1], [0, yd, 3], [12, yd], [42, yd], [42, y0 + 15]], [[42, yd], [12, yd], [0, yd, 3], [0, 0, 1]]);
      }
      shelf(15, Y0 + 2.2, 38, 4); shelf(53, Y0 + 8, 4, 12);
      // Les 4 lits du scénario : une salle sur le couloir, en face.
      for (let n = 0; n < 4; n++) {
        const x = 36 + 16 * n, g = bedUnit(x, 15, " extra");
        monitor(x + 11.6, 16.4, "eq xeq");
        if (n < 3) mark("rail xeq", poly([[x + 14.4, 13], [x + 14.4, 36]]));
        bed(g, true, [[-22, 0, 1], [24, 0, 2], [24, 12], [24, 42], [x + 4.5, 42], [x + 4.5, 37.6]], [[x + 4.5, 42], [24, 42], [24, 12], [24, 0, 2]]);
      }
      slide(true, 12, 30, 5.5); cabinet(14, 46, 4.6, 10, "eq xeq");

      // Le scanner et le reste du décor.
      G("eq", bx(84, -120, 6, 22, 13), (g) => { sl(g, 84, -120, 6, 22, 13, 0, 1.6); P("etch", k.ring("x", [90, -109, 6.8], 5.2), g); P("bore", k.ring("x", [90, -109, 6.8], 3.9), g); });
      S("eq", 90, -112, 24, 6, 3.6, 0, 1); mark("etch", k.ring("z", [98, -109, 0], 26, 48));
      S("eq", 128, -74, 22, 6, 3.6, 0, .3); screen(134, -72, 3.6); screen(143, -72, 3.6); stool(139, -66);
      decor(160, Y0, 76, 92, 1);
      shelf(151, -57, 80, 4); shelf(160, -42, 30, 4); shelf(160, -30, 30, 4); S("eq", 200, -40, 22, 6, 4, 0, .3);
      decor(100, 12, 46, 46, 1); decor(146, 12, 90, 46, 2);
      [3, 0, 3, 0, 1].forEach((v, i) => decor(12 + 46 * i, 58, i < 4 ? 46 : 40, 46, v));
      [0, 2, 3, 0, 1].forEach((v, i) => decor(12 + 46 * i, 128, i < 4 ? 46 : 40, 46, v));

      return { speed: 56, cap: 15, start: [X0 - 26, 58], far: [X0 - 96, 58], rate: .5, leave: [[-94, 0, 2], [X0, 2], [X0 - 26, 2], [X0 - 96, 2]],
        // L'ambulance descend la rue, se range sur l'aire, et le brancard entre par la porte du couloir.
        amb: { ax: false, inn: [[X0 - 48, Y0 - 260], [X0 - 48, -34], [X0 - 28, 6], [X0 - 28, 14]], out: [[X0 - 28, 22], [X0 - 48, 64], [X0 - 48, Y1 + 420]],
          rear: [X0 - 22.5, 8], toPark: [[X0 - 22.5, -3], [X0 + 16, -3]], fromPark: [[-22, -3]] } };
    };

    /* ---------- Le plan haut (mobile) : l'accueil en haut, les box dessous, le couloir en travers ---------- */
    const tallL = () => {
      const X0 = -110, Y0 = -84, X1 = 236, Y1 = 174;
      site(X0, Y0, X1, Y1, [[-62, Y0 - 22, 30], [X0 - 22, 0, 20], [-28, Y0 - 22, 24]]);
      zebra(-70, Y0 - 80, 16, 46, true);
      mark("bay", k.quad(-46, Y0 - 30, 32, 15, 0));
      for (const x of [-76, -48]) C("eq", x, Y0 - 8, .9, 3.2);

      floor("in", X0, Y0, X1 - X0, Y1 - Y0);
      floor("cor", X0, -12, X1 - X0, 24); floor("cor", X0, 104, X1 - X0, 24);
      floor("wai", X0, Y0, 76, 72);
      floor("extra", -34, -58, 88, 46);
      tiles(X0, Y0, X1, Y1);
      mark("flow", poly([[-62, Y0 + 4], [-62, -24], [-52, 0], [228, 0]]) + poly([[-52, 0], [X0 + 4, 0]]));
      mark("etch", k.outline(-70, Y0 + 3, 16, 9, 1, 0) + k.outline(X0 + 3, -7, 7, 14, 1, 0));

      wall(X0, Y0, X0, Y1, [[0, 16], [116, 14]], TF); wall(X0, Y0, X1, Y0, [[-62, 18]], TF); wall(X0, Y1, X1, Y1, [], TF); wall(X1, Y0, X1, Y1, [], TF);
      wall(X0, -12, -68, -12); wall(-34, Y0, -34, -12);
      wall(-34, -12, X1, -12, [[-24, 12], [77, 12], [123, 12], [169, 12], [214, 12]]); wall(-34, -58, 54, -58);
      for (const x of [54, 100, 146, 192]) wall(x, Y0, x, -12);
      wall(X0, 12, X1, 12, [[-63, 44.4], [-16, 12], [18, 12], [52, 12], [86, 12], [119, 12], [165, 12], [212, 12]]);
      for (const x of [-86, -40, -6, 28, 62, 96, 142, 188]) wall(x, 12, x, 58);
      wall(X0, 58, X1, 58);
      const xs = [-110, -64, -18, 28, 74, 120, 166, 212, 236], mid = xs.slice(0, -1).map((x, i) => [(x + xs[i + 1]) / 2, 12]);
      wall(X0, 104, X1, 104, mid.filter((_, i) => i !== 2)); wall(X0, 128, X1, 128, mid);
      for (const x of xs.slice(1, -1)) { wall(x, 58, x, 104); wall(x, 128, x, Y1); }

      // L'accueil.
      S("glass", -71, Y0 - .3, 5.5, .6, H - .8); S("glass", -58.5, Y0 - .3, 5.5, .6, H - .8);
      S("glass", X0 - .3, -8, .6, 4.5, H - .8); S("glass", X0 - .3, 3.5, .6, 4.5, H - .8);
      S("eq", -105, -78, 25, 5, 4.2, 0, .4); screen(-98, -75.6, 4.2); screen(-88, -75.6, 4.2); staff(-93, -80.4);
      plant(-38.5, -79); plant(-105, -17); plant(-72.5, -17);
      const row = (x0, c) => bench(x0, c).forEach(([sx]) => {
        const fy = c + 5.4;
        seats.push({ at: [sx, c], who: null, inn: [[-62, -79], [-62, fy], [sx, fy], [sx, c]], out: [[sx, fy], [-62, fy], [-56, -20]] });
      });
      for (const c of [-58, -44, -30]) { row(-107, c); row(-88, c); }
      for (const c of [-70, -56, -42]) row(-54.4, c);

      // Les 4 lits du scénario, à côté de l'accueil.
      for (let n = 0; n < 4; n++) {
        const x = -14 + 16 * n, g = bedUnit(x, -56, " extra");
        monitor(x + 11.6, -54.6, "eq xeq");
        if (n < 3) mark("rail xeq", poly([[x + 14.4, -57], [x + 14.4, -34]]));
        bed(g, true, [[-50, 0, 1], [-24, 0, 2], [-24, -12], [-24, -25], [x + 4.5, -25], [x + 4.5, -33.4]], [[x + 4.5, -25], [-24, -25], [-24, -12], [-24, 0, 2]]);
      }
      slide(true, -12, -18); cabinet(-32.6, -50, 4.6, 10, "eq xeq");
      shelf(-30, Y0 + 1.6, 40, 4); shelf(16, Y0 + 1.6, 34, 4); S("eq", -28, -72, 8, 6, 4, 0, .3);

      // Les box, porte au nord sur le couloir.
      [-40, -6, 28, 62].forEach((x0) => {
        const g = bedUnit(x0 + 5.2, 15);
        ivPole(x0 + 2.7, 16.6); monitor(x0 + 16.6, 16.6); cabinet(x0 + 1.2, 38, 4.6, 10); stool(x0 + 26, 42);
        mark("rail", poly([[x0 + 1, 37], [x0 + 20, 37]]));
        bed(g, false, [[-50, 0, 1], [x0 + 24, 0, 2], [x0 + 24, 12], [x0 + 24, 24], [x0 + 17.6, 28]], [[x0 + 24, 24], [x0 + 24, 12], [x0 + 24, 0, 2]]);
      });

      // Le poste de soins et le décor.
      S("eq", -84, 14, 42, 5, 4.2, 0, .4); screen(-74, 16.4, 4.2); screen(-60, 16.4, 4.2); staff(-68, 26); staff(-54, 31); shelf(-85, 26, 4, 26); stool(-74, 34);
      shelf(X0 + 1.6, 20, 4, 30);
      [1, 0, 2, 0].forEach((v, i) => decor(54 + 46 * i, Y0, i < 3 ? 46 : 44, 72, v));
      [1, 2, 0].forEach((v, i) => decor(96 + 46 * i, 12, 46, 46, v));
      const kinds = [0, 3, -1, 2, 3, 0, 1, 0];
      kinds.forEach((v, i) => { if (v < 0) lift(xs[i], 58, 46, 46, true); else decor(xs[i], 58, xs[i + 1] - xs[i], 46, v); decor(xs[i], 128, xs[i + 1] - xs[i], 46, (v + 5) % 4); });

      return { speed: 48, cap: 13, start: [-62, Y0 - 26], far: [-62, Y0 - 96], rate: .33, leave: [[-100, 0, 2], [X0, 2], [X0 - 26, 2], [X0 - 96, 2]],
        amb: { ax: true, inn: [[X0 - 260, Y0 - 66], [-78, Y0 - 66], [-48, Y0 - 28], [-44, Y0 - 28]], out: [[-36, Y0 - 34], [-6, Y0 - 66], [X1 + 420, Y0 - 66]],
          rear: [-48, Y0 - 22.5], toPark: [[-59, Y0 - 22.5], [-59, Y0 + 8]], fromPark: [[-59, -22], [-50, -3]] } };
    };

    L = (tall ? tallL : wideL)();

    /* ---------- Les murs, fondus en un seul réseau ---------- */
    // Les murs se recouvrent aux angles : une grille dit où il y a de la matière, et seuls les
    // bords entre plein et vide sont tracés.
    {
      const uniq = (a) => [...new Set(a.map(r2))].sort((p, q) => p - q);
      const xs = uniq(walls.flatMap((w) => [w.x, w.x + w.w])), ys = uniq(walls.flatMap((w) => [w.y, w.y + w.d]));
      const xi = new Map(xs.map((v, i) => [v, i])), yi = new Map(ys.map((v, i) => [v, i]));
      const nx = xs.length - 1, ny = ys.length - 1, own = new Int16Array(Math.max(0, nx * ny)).fill(-1);
      walls.forEach((w, p) => {
        const [i0, i1, j0, j1] = [xi.get(w.x), xi.get(r2(w.x + w.w)), yi.get(w.y), yi.get(r2(w.y + w.d))];
        for (let j = j0; j < j1; j++) for (let i = i0; i < i1; i++) if (own[j * nx + i] < 0) own[j * nx + i] = p;
      });
      const at = (i, j) => (i >= 0 && j >= 0 && i < nx && j < ny ? own[j * nx + i] : -1);
      const parts = walls.map(() => ({ left: "", right: "", edges: "", top: "" }));
      for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) {
        const p = at(i, j); if (p < 0) continue;
        const q = parts[p], [x0, x1, y0, y1] = [xs[i], xs[i + 1], ys[j], ys[j + 1]];
        q.top += k.quad(x0, y0, x1 - x0, y1 - y0, H);
        if (at(i, j + 1) < 0) { q.left += fY(x0, x1, y1, 0, H); q.edges += s3([x0, y1, 0], [x1, y1, 0]) + s3([x0, y1, H], [x1, y1, H]); }
        if (at(i + 1, j) < 0) { q.right += fX(x1, y0, y1, 0, H); q.edges += s3([x1, y0, 0], [x1, y1, 0]) + s3([x1, y0, H], [x1, y1, H]); }
        if (at(i, j - 1) < 0) q.edges += s3([x0, y0, H], [x1, y0, H]);
        if (at(i - 1, j) < 0) q.edges += s3([x0, y0, H], [x0, y1, H]);
      }
      for (let j = 0; j <= ny; j++) for (let i = 0; i <= nx; i++) {
        const [a, b, c] = [at(i - 1, j - 1), at(i, j - 1), at(i - 1, j)], [A, Bb, Cc] = [a >= 0, b >= 0, c >= 0];
        if (at(i, j) >= 0 || !(A || Bb || Cc) || (A && Bb && !Cc) || (A && Cc && !Bb)) continue;
        parts[A ? a : Bb ? b : c].edges += s3([xs[i], ys[j], 0], [xs[i], ys[j], H]);
      }
      walls.forEach((w, p) => {
        const q = parts[p], g = el("g", { class: "wall" });
        P("left", q.left, g); P("right", q.right, g); P("cap", q.top, g); P("edges", q.edges, g);
        items.push({ el: g, box: w });
      });
    }

    /* ---------- Le tri en profondeur ---------- */
    // Tout ce qui ne bouge pas est trié une fois ; les patients viennent s'y glisser à chaque image.
    // A passe avant B s'il est derrière lui le long d'un axe ; seuls ceux qui se recouvrent à l'écran comptent.
    {
      for (const it of items) { const b = it.box; it.bb = bbOf(b); it.sum = b.x + b.w / 2 + b.y + b.d / 2 + b.z + b.h / 2; }
      const n = items.length, deg = new Int16Array(n), adj = items.map(() => []), done = new Uint8Array(n);
      const behind = (a, b) => a.x + a.w <= b.x + .001 || a.y + a.d <= b.y + .001 || a.z + a.h <= b.z + .001;
      for (let i = 0; i < n; i++) for (let j = i + 1; j < n; j++) {
        const p = items[i].bb, q = items[j].bb;
        if (p[0] > q[2] || q[0] > p[2] || p[1] > q[3] || q[1] > p[3]) continue;
        const ab = behind(items[i].box, items[j].box), ba = behind(items[j].box, items[i].box);
        if (ab && !ba) { adj[i].push(j); deg[j]++; } else if (ba && !ab) { adj[j].push(i); deg[i]++; }
      }
      st = [];
      for (let c = 0; c < n; c++) {
        let best = -1, any = -1;
        for (let i = 0; i < n; i++) {
          if (done[i]) continue;
          if (any < 0 || items[i].sum < items[any].sum) any = i;
          if (!deg[i] && (best < 0 || items[i].sum < items[best].sum)) best = i;
        }
        const i = best < 0 ? any : best;
        done[i] = 1; st.push(items[i]);
        for (const j of adj[i]) deg[j]--;
      }
      solids = el("g", { class: "solids" });
      for (const it of st) solids.appendChild(it.el);
      svg.appendChild(solids);
    }

    /* ---------- Ce qui roule : l'ambulance et le brancard, dessinés une fois à l'origine du monde ---------- */
    ambG = ambShape(el("g", { class: "amb" }), 0, 0, L.amb.ax);
    gurG = {};
    for (const d of ["+x", "-x", "+y", "-y"]) for (const f of [0, 1]) gurG[d + f] = gurney(d, f);
    beds.filter((b) => b.extra).forEach((b, i) => (b.g.style.transitionDelay = `${i * 90}ms`));

    /* ---------- La simulation repart, déjà vivante ---------- */
    pts = []; nextArrival = 0; nextCall = 0; t = 0; amb = null; gur = null; nextAmb = 3 + Math.random() * 4; waits = [];
    if (first) { mode = 0; modeT = 0; }
    setMode(mode);
    for (let i = 0; i < (mode ? 2 : 9); i++) spawn();
    pts.forEach((p) => { [p.x, p.y] = p.seat.at; p.path = []; p.age = 1; p.since = -Math.random() * 12; });
    // Les lits ouverts sont déjà occupés, chacun à un moment différent de son soin.
    for (const b of beds) {
      if (b.extra && !mode) continue;
      const p = { g: figure.cloneNode(true), x: b.g.c[0], y: b.g.c[1], z: 0, age: 1, o: 0, v: L.speed, state: "care", bed: b, path: [], seq: 0, until: .4 + Math.random() * CARE };
      p.g.setAttribute("class", "pt"); b.who = p; b.g.classList.add("on", "in"); b.g.classList.remove("ghost"); pts.push(p);
    }
    const n = (first ? warm : 4) * 30;
    for (let i = 0; i < n; i++) tick(1 / 30, !first);
    first = false;
    draw();
    requestAnimationFrame(() => requestAnimationFrame(() => plan.classList.remove("still")));
  };

  /* ---------- Le modèle ----------
     Les arrivées suivent un processus de Poisson ; chaque lit enchaîne trajet, soin et sortie.
     L'attente affichée est la vraie : la moyenne des derniers patients appelés, à l'échelle de l'horloge. */
  const MIN = 6;                       // minutes de l'horloge par seconde simulée
  const CARE = 6;                      // durée moyenne d'un soin, en secondes simulées
  const FLUX = [.75, 1.3, 1.9];        // arrivées, en multiple de ce que les lits d'aujourd'hui écoulent : calme, normal, fort
  const LIE = .5;                      // secondes pour monter sur le lit, ou en descendre
  let flux = 1, speed = 1, auto = true, waits = [];
  const ease = (u) => u * u * (3 - 2 * u);
  const way = (p, path) => path.map(([x, y, f]) => (f === 1 ? [x + p.o, y + p.o] : f === 2 ? [x, y + p.o] : f === 3 ? [x + p.o, y] : [x, y]));
  const care = () => CARE * (.7 + .6 * Math.random());

  const spawn = () => {
    const free = seats.filter((s) => !s.who);
    if (!free.length) return;
    const seat = free[Math.floor(Math.random() * free.length)];
    const g = figure.cloneNode(true); g.setAttribute("class", "pt wait");
    // On arrive par la rue, hors champ, et on passe les portes : personne n'apparaît au milieu de la scène.
    const p = { g, x: L.far[0], y: L.far[1], z: 0, age: 0, o: 0, v: L.speed * (.9 + .2 * Math.random()), state: "wait", seat, since: t, seq: ++seq };
    p.path = way(p, [L.start, ...seat.inn]);
    seat.who = p; pts.push(p);
  };

  // Une ambulance à la fois : elle arrive, dépose son brancard, attend qu'il revienne, repart.
  const callAmb = () => {
    if (amb || !L) return false;
    const [x, y] = L.amb.inn[0];
    amb = { x, y, path: L.amb.inn.slice(1).map((q) => [...q]), v: 0, top: 150, state: "in", g: ambG };
    amb.g.classList.add("siren");
    syncAmb();
    return true;
  };
  const step = (o, d) => { // avance o le long de son chemin, retient le sens de la marche
    let s = d;
    while (s > 0 && o.path.length) {
      const [tx, ty] = o.path[0], dx = tx - o.x, dy = ty - o.y, dd = Math.hypot(dx, dy);
      if (dd > .01) o.dir = Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? "+x" : "-x") : (dy > 0 ? "+y" : "-y");
      if (dd <= s) { o.x = tx; o.y = ty; o.path.shift(); s -= dd; } else { o.x += dx / dd * s; o.y += dy / dd * s; s = 0; }
    }
  };
  const left = (o) => { let d = 0, x = o.x, y = o.y; for (const [px, py] of o.path) { d += Math.hypot(px - x, py - y); x = px; y = py; } return d; };

  const setMode = (m) => {
    mode = m; app.classList.toggle("scen", m === 1);
    segS.forEach((s, i) => s.classList.toggle("on", i === m));
    beds.forEach((b) => b.g.classList.toggle("ghost", b.extra && m === 0 && !b.who));
  };
  const switchTo = (m) => { if (m === mode) return; modeT = 0; setMode(m); };
  segS.forEach((s, i) => s.addEventListener("click", () => { auto = false; app.classList.add("manual"); switchTo(i); }));

  const tick = (dt, frozen) => {
    if (!(dt > 0) || !L) return;
    t += dt;
    if (!frozen && auto) { modeT += dt; if (modeT > 12) switchTo(1 - mode); }

    // Les arrivées à pied.
    if (t > nextArrival) { spawn(); nextArrival = t - Math.log(1 - Math.random()) / (FLUX[flux] * L.rate); }
    // Les ambulances, de temps en temps.
    if (!frozen && auto && t > nextAmb && !amb) callAmb();

    // Un lit libre prend d'abord le brancard qui attend, puis le patient assis depuis le plus longtemps.
    for (const b of beds) {
      if (t < nextCall) break;
      if (b.who || (b.extra && mode === 0)) continue;
      if (gur && gur.state === "park") {
        b.who = gur; gur.bed = b; b.g.classList.add("on");
        const tail = way(gur, [...L.amb.fromPark, ...b.inn.slice(1, -1)]); // il s'arrête au pied du lit, pas dessus
        gur.path = tail.map((q) => [...q]); gur.route.push(...tail); gur.state = "toBed";
        nextCall = t + .4; continue;
      }
      let p = null;
      for (const q of pts) if (q.state === "wait" && !q.path.length && (!p || q.since < p.since)) p = q;
      if (!p) break;
      waits.push((t - p.since) * MIN); if (waits.length > 14) waits.shift();
      p.seat.who = null; b.who = p; p.bed = b; b.g.classList.add("on");
      p.g.classList.remove("wait", "long"); p.long = false;
      p.o = -(2 + 6 * Math.random());
      p.path = way(p, [...p.seat.out, ...b.inn]); p.state = "toBed"; p.seq = ++seq;
      nextCall = t + .5;
    }

    for (let i = pts.length - 1; i >= 0; i--) {
      const p = pts[i];
      p.age += dt;
      if (p.state === "climb" || p.state === "getup") {
        p.lie += dt;
        const u = ease(Math.min(1, p.lie / LIE)), [ax, ay] = p.state === "climb" ? p.from : p.bed.g.c, [bx2, by2] = p.state === "climb" ? p.bed.g.c : p.from;
        p.x = ax + (bx2 - ax) * u; p.y = ay + (by2 - ay) * u;
        if (p.lie >= LIE) {
          if (p.state === "climb") { p.state = "care"; p.until = t + care(); p.g.remove(); p.bed.g.classList.add("in"); }
          else { const b = p.bed; p.state = "out"; p.o = 2 + 6 * Math.random(); p.path = way(p, [...b.out, ...L.leave]); p.seq = ++seq; b.who = null; b.g.classList.remove("on"); if (b.extra && mode === 0) b.g.classList.add("ghost"); }
        }
      } else if (p.path.length) {
        let s = p.v * dt;
        // On ne se marche pas dessus : qui trouve un autre marcheur juste devant lui, parti avant lui, attend son tour.
        const [nx, ny] = p.path[0], nd = Math.hypot(nx - p.x, ny - p.y) || 1, ux = (nx - p.x) / nd, uy = (ny - p.y) / nd;
        for (const q of pts) {
          if (q === p || q.seq > p.seq || q.state === "care" || q.state === "climb" || q.state === "getup" || (!q.path.length && q.state === "wait")) continue;
          const ax = q.x - p.x, ay = q.y - p.y, f = ax * ux + ay * uy;
          if (f > 0 && f < 5.4 && Math.abs(ax * uy - ay * ux) < 4) { s = 0; break; }
        }
        step(p, s);
      } else if (p.state === "toBed") {
        p.state = "climb"; p.lie = 0; p.from = [p.x, p.y]; // il monte sur le lit, puis s'y allonge d'un coup
      } else if (p.state === "care" && t > p.until) {
        // Il se lève : le corps allongé disparaît, le pion réapparaît sur le lit et en descend.
        p.bed.g.classList.remove("in"); p.state = "getup"; p.lie = 0; p.from = p.bed.inn[p.bed.inn.length - 1].slice(0, 2); p.age = 1; p.os = "";
      } else if (p.state === "out") {
        p.g.remove(); pts.splice(i, 1);
      }
    }

    // L'ambulance : elle freine à l'approche, attend son brancard, repart en accélérant.
    if (amb) {
      const d = left(amb);
      amb.v = amb.state === "in" ? Math.min(amb.top, 6 + 1.6 * d) : amb.state === "out" ? Math.min(amb.top, amb.v + 70 * dt) : 0;
      step(amb, amb.v * dt);
      if (amb.state === "in" && !amb.path.length) {
        amb.state = "stop"; amb.g.classList.remove("siren");
        const [x, y] = L.amb.rear;
        gur = { x, y, o: -3, v: 26, full: 1, state: "in", dir: L.amb.ax ? "-x" : "-y", age: 0, path: L.amb.toPark.map((q) => [...q]) };
        gur.route = [[x, y], ...gur.path.map((q) => [...q])];
      } else if (amb.state === "out" && !amb.path.length) {
        amb.g.remove(); amb = null; nextAmb = t + 14 + Math.random() * 12;
      }
    }
    if (gur) {
      gur.age += dt;
      step(gur, gur.state === "park" || gur.state === "hold" ? 0 : gur.v * dt);
      if (gur.state === "in" && !gur.path.length) gur.state = "park";
      else if (gur.state === "toBed" && !gur.path.length) {
        // Le transfert : le patient passe du brancard au lit ; il est pris en charge sans attendre.
        const b = gur.bed, p = { g: figure.cloneNode(true), x: b.g.c[0], y: b.g.c[1], z: 0, age: 1, o: 0, v: L.speed, state: "care", bed: b, path: [], seq: 0, until: t + care() * 1.4 };
        p.g.setAttribute("class", "pt"); b.who = p; b.g.classList.add("in"); pts.push(p);
        gur.full = 0; gur.state = "hold"; gur.hold = t + .6;
      } else if (gur.state === "hold" && t > gur.hold) {
        gur.state = "back"; gur.path = gur.route.slice(0, -1).reverse().map((q) => [...q]); gur.v = 34;
      } else if (gur.state === "back" && !gur.path.length) {
        gur.g && gur.g.remove(); gur = null;
        if (amb) { amb.state = "out"; amb.path = L.amb.out.map((q) => [...q]); }
      }
    }

    if (frozen) waits.length = Math.min(waits.length, 14);
    // L'attente : la vraie, moyenne des derniers patients appelés ; ceux qui attendent encore la tirent vers le haut.
    const queue = pts.reduce((n, p) => n + (p.state === "wait"), 0);
    let sum = 0, cnt = 0;
    for (const w of waits) { sum += w; cnt++; }
    for (const q of pts) if (q.state === "wait" && !q.path.length && (t - q.since) * MIN > (cnt ? sum / cnt : 0)) { sum += (t - q.since) * MIN; cnt++; }
    const target = cnt ? sum / cnt : 10;
    waitAvg += (target - waitAvg) * Math.min(1, dt * 1.2);
    if (!Number.isFinite(waitAvg)) waitAvg = target;
    if (!mode) ref = waitAvg;
    const m = Math.max(1, Math.round(waitAvg));
    const txt = m < 60 ? `${m} min` : `${Math.floor(m / 60)} h ${String(m % 60).padStart(2, "0")}`;
    const gain = Math.round(ref - waitAvg);
    const dl = mode && gain > 0 ? `−${gain} min` : "";
    if (shown !== txt) kpi.textContent = shown = txt;
    if (shownD !== dl) delta.textContent = shownD = dl;
    const open = mode ? beds.length : beds.length - 4;
    const used = beds.reduce((n, b) => n + (!!b.who && !(b.extra && !mode)), 0);
    const put = (k2, e, v) => { if (hud[k2] !== v) e.textContent = hud[k2] = v; };
    put("q", qEl, String(queue)); put("occ", occEl, `${Math.min(used, open)}/${open}`);
    clock += dt * MIN;
    const cm = Math.floor(clock) % 1440;
    put("clock", clockEl, `${String(Math.floor(cm / 60)).padStart(2, "0")}:${String(cm % 60).padStart(2, "0")}`);
    prog.style.setProperty("--p", Math.min(1, modeT / 12).toFixed(3));
    if (ambBtn.disabled !== !!amb) { ambBtn.disabled = !!amb; ambLbl.textContent = amb ? "En route" : "Ambulance"; }
    for (const q of pts) if (q.state === "wait") { const long = !q.path.length && t - q.since > 20; if (q.long !== long) q.g.classList.toggle("long", q.long = long); }
  };
  let clock = 8 * 60;

  /* ---------- Le dessin ----------
     Tout ce qui bouge est glissé dans la pile, juste devant ce qu'il cache et derrière ce qui le cache. */
  const sbb = (b) => [k.iso(b.x, b.y + b.d, b.z)[0], k.iso(b.x, b.y, b.z + b.h)[1], k.iso(b.x + b.w, b.y, b.z)[0], k.iso(b.x + b.w, b.y + b.d, b.z)[1]];
  const slotOf = (pb, sum, bb, pad) => {
    const [x0, y0, x1, y1] = [bb[0] - pad, bb[1] - pad, bb[2] + pad, bb[3] + pad];
    let lastB = -1, firstF = -1;
    for (let j = 0; j < st.length; j++) {
      const s = st[j], q = s.bb;
      if (q[0] > x1 || q[2] < x0 || q[1] > y1 || q[3] < y0) continue;
      const sb = s.box;
      const sBehind = sb.x + sb.w <= pb.x || sb.y + sb.d <= pb.y || sb.z + sb.h <= pb.z;
      const pBehind = pb.x + pb.w <= sb.x || pb.y + pb.d <= sb.y || pb.z + pb.h <= sb.z;
      if (sBehind !== pBehind ? sBehind : s.sum < sum) lastB = j; else if (firstF < 0) firstF = j;
    }
    return firstF >= 0 && firstF <= lastB ? firstF : lastB >= 0 ? lastB + 1 : firstF;
  };
  const place = (o, g, pb, act) => {
    const sum = pb.x + pb.w / 2 + pb.y + pb.d / 2 + pb.z + pb.h / 2, bb = sbb(pb);
    let slot = slotOf(pb, sum, bb, 0);
    if (slot < 0) slot = slotOf(pb, sum, bb, 14 * sc);
    act.push({ g, slot: slot < 0 ? st.length : slot, sum });
  };
  const syncAmb = () => { if (amb) { const s = k.shift(amb.x, amb.y, 0); amb.g.setAttribute("transform", `translate(${s.x} ${s.y})`); } };
  const draw = () => {
    if (!solids) return;
    const act = [];
    for (const p of pts) {
      if (p.state === "care") continue;
      const u = p.state === "climb" || p.state === "getup" ? ease(Math.min(1, p.lie / LIE)) : 0;
      p.z = p.state === "wait" && !p.path.length ? SEAT_H : p.state === "climb" ? u * BED_H : p.state === "getup" ? (1 - u) * BED_H : 0;
      const s = k.shift(p.x, p.y, p.z);
      p.g.setAttribute("transform", `translate(${s.x} ${s.y})`);
      // Fondus doux en arrivant de la rue et en la rejoignant ; aucun fondu au lit : on y monte, on s'y couche.
      let o = Math.min(1, p.age / .8);
      if (p.state === "out" && p.path.length === 1) o = Math.min(o, Math.hypot(p.path[0][0] - p.x, p.path[0][1] - p.y) / 40);
      const os = o.toFixed(2);
      if (p.os !== os) { p.os = os; p.g.setAttribute("opacity", os); }
      place(p, p.g, { x: p.x - R, y: p.y - R, z: p.z, w: 2 * R, d: 2 * R, h: 8 }, act);
    }
    if (amb) {
      syncAmb();
      place(amb, amb.g, L.amb.ax ? { x: amb.x, y: amb.y, z: 0, w: 27, d: 11, h: 10 } : { x: amb.x, y: amb.y, z: 0, w: 11, d: 27, h: 10 }, act);
    }
    if (gur) {
      const key = gur.dir + gur.full, g = gurG[key];
      if (gur.g !== g) { gur.g && gur.g.remove(); gur.g = g; }
      const s = k.shift(gur.x, gur.y, 0);
      g.setAttribute("transform", `translate(${s.x} ${s.y})`);
      g.setAttribute("opacity", Math.min(1, gur.age / .4).toFixed(2));
      const ax = gur.dir[1] === "x", sg = gur.dir[0] === "+" ? 1 : -1, u0 = sg > 0 ? -11.4 : -6.5;
      place(gur, g, ax ? { x: gur.x + u0, y: gur.y - 2.6, z: 0, w: 17.9, d: 5.2, h: 9 } : { x: gur.x - 2.6, y: gur.y + u0, z: 0, w: 5.2, d: 17.9, h: 9 }, act);
    }
    act.sort((a, b) => a.slot - b.slot || a.sum - b.sum);
    let next = null, ai = act.length - 1;
    for (let j = st.length; j >= 0; j--) {
      while (ai >= 0 && act[ai].slot === j) {
        const g = act[ai--].g;
        if (g.parentNode !== solids || g.nextSibling !== next) solids.insertBefore(g, next);
        next = g;
      }
      if (j > 0) next = st[j - 1].el;
    }
  };

  /* ---------- Les commandes du joueur ---------- */
  const ambBtn = app.querySelector(".amb-btn"), ambLbl = ambBtn.querySelector("span");
  ambBtn.addEventListener("click", () => callAmb());
  for (const b of app.querySelectorAll(".spd button")) b.addEventListener("click", () => {
    speed = +b.dataset.s;
    for (const o of app.querySelectorAll(".spd button")) o.classList.toggle("on", o === b);
    app.classList.toggle("paused", !speed);
  });
  const fl = [...app.querySelectorAll(".flux span")];
  fl.forEach((b, i) => b.addEventListener("click", () => { flux = i; fl.forEach((o, j) => o.classList.toggle("on", j === i)); nextArrival = Math.min(nextArrival, t + 1 / (FLUX[i] * L.rate)); }));

  // La scène démarre déjà vivante : quelques secondes simulées d'avance. Elle est redessinée quand le cadre change de taille.
  fit();
  build();
  let rz = 0;
  new ResizeObserver(() => {
    const rc = plan.getBoundingClientRect();
    clearTimeout(rz);
    if (W && Math.abs(rc.width - W) < .04 * W && Math.abs(rc.height - Hh) < .04 * Hh && rc.width / rc.height < 1.25 === W / Hh < 1.25) return;
    rz = setTimeout(build, 140);
  }).observe(plan);
  let last = performance.now();
  const frame = (now) => {
    requestAnimationFrame(frame);
    const dt = Math.max(0, Math.min(.05, (now - last) / 1000)); last = now;
    for (let i = 0; i < speed; i++) tick(dt);
    draw();
  };
  requestAnimationFrame(frame);
  window.__sim = { get t() { return t; }, get pts() { return pts; }, get beds() { return beds; }, get waitAvg() { return waitAvg; }, get amb() { return amb; }, get gur() { return gur; }, callAmb, tick, draw };
  addEventListener("resize", () => fit());
  document.fonts.ready.then(() => fit());
}
