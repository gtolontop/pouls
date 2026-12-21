// L'accueil : le menu du mobile, le titre ajusté, puis le jeu des urgences du hero.
import { createIso } from "/assets/iso.js?v=29";
import { P, MOTIFS, SCHED, ROLES, hourOf, prepare, draw as trace, victims, areaOf, tests } from "/assets/pouls.js?v=29";
import { createGL } from "/assets/gl.js?v=33";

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

  // Les urgences, comme un jeu de gestion, en isométrie. Les patients entrent à pied ou en ambulance ;
  // l'infirmière d'accueil les trie (une couleur de gravité, un motif) ; les verts vont en consultation,
  // les jaunes et les orange en box, les rouges au déchocage. Une infirmière de box les installe et prélève
  // le bilan, un médecin les examine, un brancardier les emmène à la radio ou au scanner ; le médecin revient
  // avec les résultats ; ils rentrent chez eux, ou montent à l'étage s'il y a un lit, ou attendent à l'UHCD.
  // Le joueur règle l'équipe heure par heure ; Pouls, qui rejoue les heures à venir, dit où ça va coincer.
  // Le service est un seul plan, plus grand que le cadre : on le fait glisser, on zoome.
  const NS = "http://www.w3.org/2000/svg";
  const app = document.querySelector(".app"), svg = app.querySelector(".plan svg"), plan = app.querySelector(".plan");
  const el = (tag, attrs = {}, parent) => { const e = document.createElementNS(NS, tag); for (const k in attrs) e.setAttribute(k, attrs[k]); if (parent) parent.appendChild(e); return e; };
  const warm = Math.max(0, Math.min(120, +(new URLSearchParams(location.search).get("t") || 5) || 0));

  const COS = Math.cos(Math.PI / 6);
  const S0 = 3;                          // le monde est dessiné une fois à cette échelle ; la caméra zoome par-dessus
  const H = 6, T = 1.6, TF = 2.6;      // murs : hauteur, épaisseur des cloisons et des façades
  const R = 2.2, SEAT_H = 2.4, BED_H = 3.2, GZ = 3.3, TABLE_H = 3.6; // un pion ; hauteurs d'assise, de lit, de brancard, de table
  const r2 = (v) => Math.round(v * 100) / 100;

  // Le monde dessiné, une fois pour toutes.
  let k, sc = S0, W = 0, Hh = 0, L, st = [], solids, figure, tpl = {}, ambG, camG, nightR;
  let ags = [], seats = [], stands = [], places = [], deskQ = [], ambs = [], scanBusy = null, radioBusy = null, ambQ = [], avalQ = [];
  let nextArrival = 0, nextAmb = 0, nextCall = 0;
  // Le jeu.
  let t = 0, clock = 16 * 60, sched = SCHED(), speed = 1, seq = 0, waits = [], log = [], waitAvg = 30, aval = 1, sel = null, hov = null;
  let evs = [], day = -1, relT = [], ds = null;
  const rolled = new Set();

  const build = () => {
    k = createIso({ scale: S0, origin: [0, 0] });
    svg.replaceChildren();
    camG = el("g", { class: "cam" }, svg);
    const ground = el("g", { class: "ground" }, camG);

    /* ---------- Les outils de dessin ---------- */
    const P_ = (cls, d, parent) => el("path", { class: cls, d }, parent);
    const solid = (g, f) => { P_("left", f.left, g); P_("right", f.right, g); P_("edges", f.edges, g); P_("top", f.top, g); return g; };
    const bx = (x, y, w, d, h, z = 0, r = 0) => ({ x: r2(x), y: r2(y), z, w: r2(w), d: r2(d), h, r });
    const bbOf = ({ x, y, z, w, d, h }) => [k.iso(x, y + d, z)[0], k.iso(x, y, z + h)[1], k.iso(x + w, y, z)[0], k.iso(x + w, y + d, z)[1]];
    const s3 = (a, b) => k.seg(k.iso(...a), k.iso(...b));
    const poly = (p, z = 0, close = false) => k.pathOf(p.map(([x, y]) => k.iso(x, y, z)), close);
    const fY = (x0, x1, y, z0, z1) => k.face([[x0, y, z1], [x1, y, z1], [x1, y, z0], [x0, y, z0]]); // un rectangle sur une face tournée vers +y
    const fX = (x, y0, y1, z0, z1) => k.face([[x, y0, z1], [x, y1, z1], [x, y1, z0], [x, y0, z0]]); // idem vers +x
    const sl = (g, x, y, w, d, h, z = 0, r = 0) => solid(g, k.slab(bx(x, y, w, d, h, z, r)));
    const cyl = (g, x, y, radius, h, z = 0) => solid(g, k.cylinder({ x, y, z, radius, h }));

    // Tout ce qui a un volume passe par G : il sera trié en profondeur.
    const items = [];
    let G = (cls, box, fn) => { const g = el("g", { class: cls }); fn(g); items.push({ el: g, box }); return g; };
    let S = (cls, x, y, w, d, h, z = 0, r = 0) => { const b = bx(x, y, w, d, h, z, r); return G(cls, b, (g) => solid(g, k.slab(b))); };
    let C = (cls, x, y, radius, h, z = 0) => G(cls, bx(x - radius, y - radius, 2 * radius, 2 * radius, h, z), (g) => cyl(g, x, y, radius, h, z));
    let floor = (cls, x, y, w, d) => P_("fl " + cls, k.quad(x, y, w, d, 0), ground);
    const mark = (cls, d) => P_(cls, d, ground);
    // Une enseigne : le nom de la pièce, posé au-dessus de son mur du fond, toujours lisible.
    const tags = [];
    const label = (x, y, text) => tags.push([x, y, text]);

    // Une personne : un pion, dessiné une fois à l'origine du monde puis déplacé. La tête porte la couleur
    // de gravité ; au-dessus, la bulle « ! » de l'attente trop longue ; autour, l'anneau d'un soin en cours.
    figure = el("g");
    cyl(figure, 0, 0, R, 5.2);
    {
      const [hx, hy] = k.iso(0, 0, 7.3), hr = r2(2 * sc);
      el("circle", { class: "top head", cx: r2(hx), cy: r2(hy), r: hr }, figure);
      el("circle", { class: "pr", cx: r2(hx), cy: r2(hy), r: r2(hr + 3), pathLength: 1, transform: `rotate(-90 ${r2(hx)} ${r2(hy)})` }, figure);
      el("circle", { class: "ring", cx: r2(hx), cy: r2(hy), r: r2(hr + 5.5) }, figure);
      // L'attente trop longue : une pastille ronde, accrochée en haut à droite du repère de gravité.
      const bub = el("g", { class: "bub" }, figure), bx_ = r2(hx + hr * .95), by_ = r2(hy - hr * .95);
      el("circle", { cx: bx_, cy: by_, r: 4.6 }, bub);
      const tx = el("text", { x: bx_, y: r2(by_ + 2.9) }, bub); tx.textContent = "!";
    }

    /* ---------- Les murs ---------- */
    // Un mur suit un axe, percé de portes [centre, largeur].
    const walls = [];
    let wall = (x0, y0, x1, y1, gaps = [], th = T) => {
      const ax = y0 === y1, a1 = ax ? x1 : y1, f = ax ? y0 : x0;
      let u = (ax ? x0 : y0) - th / 2;
      const cuts = gaps.map(([c, w]) => [c - w / 2, c + w / 2]).sort((a, b) => a[0] - b[0]);
      for (const [g0, g1] of [...cuts, [a1 + th / 2, 0]]) {
        if (g0 - u > .2) walls.push(ax ? bx(u, f - th / 2, g0 - u, th, H) : bx(f - th / 2, u, th, g0 - u, H));
        u = g1;
      }
    };
    // Une porte coulissante vitrée, rangée contre le mur, du côté qu'on voit.
    let slide = (ax, f, from, len = 11.5) => (ax ? S("glass", from, f + T / 2, len, .6, H - 1.2) : S("glass", f + T / 2, from, .6, len, H - 1.2));

    /* ---------- Le mobilier ---------- */
    // Un banc de trois places, dossier au fond : rend le centre de chaque assise.
    let bench = (x, c, n = 3) => {
      const w = n * 6.2 + .4;
      G("seat", bx(x, c - 2.8, w, 5.6, SEAT_H), (g) => {
        sl(g, x, c - 2.8, w, 5.6, SEAT_H, 0, .7);
        let d = ""; for (let i = 1; i < n; i++) d += s3([x + .2 + i * 6.2, c - 2.6, SEAT_H], [x + .2 + i * 6.2, c + 2.6, SEAT_H]);
        P_("etch", d, g);
      });
      S("seat", x, c - 3.9, w, 1.1, 5.4, 0, .4);
      return Array.from({ length: n }, (_, i) => [r2(x + 3.3 + i * 6.2), c]);
    };
    let screen = (x, y, z, ax = true) => (ax ? S("scr", x - 1.9, y - .3, 3.8, .6, 2.7, z + .5, .2) : S("scr", x - .3, y - 1.9, .6, 3.8, 2.7, z + .5, .2));
    let stool = (x, y, cls = "eq") => C(cls, x, y, 1.5, 2.4);
    let plant = (x, y) => G("plant", bx(x - 2.6, y - 2.6, 5.2, 5.2, 8), (g) => { cyl(el("g", { class: "pot" }, g), x, y, 1.7, 2.6); cyl(g, x, y, 2.7, 2.6, 2.6); cyl(g, x, y, 1.8, 2.2, 5.2); });
    let cabinet = (x, y, w, d, cls = "eq", sink = true, h = 4.4) => G(cls, bx(x, y, w, d, h), (g) => {
      sl(g, x, y, w, d, h, 0, .3);
      P_("etch", w >= d
        ? s3([x + .7, y + d, h / 2], [x + w - .7, y + d, h / 2]) + s3([x + w / 2, y + d, .5], [x + w / 2, y + d, h - .5])
        : s3([x + w, y + .7, h / 2], [x + w, y + d - .7, h / 2]) + s3([x + w, y + d / 2, .5], [x + w, y + d / 2, h - .5]), g);
      if (sink) P_("etch", w >= d ? k.outline(x + 1, y + .9, w / 2 - 1.4, d - 1.8, .8, h) : k.outline(x + .9, y + 1, w - 1.8, d / 2 - 1.4, .8, h), g);
    });
    let shelf = (x, y, w, d, h = 5.6) => G("eq", bx(x, y, w, d, h), (g) => {
      sl(g, x, y, w, d, h, 0, .2);
      let e = "";
      for (const z of [h / 3, 2 * h / 3]) e += w >= d ? s3([x + .4, y + d, z], [x + w - .4, y + d, z]) : s3([x + w, y + .4, z], [x + w, y + d - .4, z]);
      const n = Math.round(Math.max(w, d) / 6);
      for (let i = 1; i < n; i++) e += w >= d ? s3([x + i * w / n, y + d, .3], [x + i * w / n, y + d, h - .3]) : s3([x + w, y + i * d / n, .3], [x + w, y + i * d / n, h - .3]);
      P_("etch", e, g);
    });
    let ivPole = (x, y, cls = "eq") => G(cls, bx(x - 1.3, y - 1.3, 2.6, 2.6, 11.4), (g) => {
      P_("edges", k.ring("z", [x, y, 0], 1.3, 14) + s3([x, y, 0], [x, y, 11]) + s3([x - 1.5, y, 11], [x + 1.5, y, 11]), g);
      P_("bag", fY(x + .5, x + 2.3, y, 7.6, 10.5), g);
      P_("edges", s3([x + 1.4, y, 7.6], [x + 1.4, y, 5.2]), g);
    });
    let monitor = (x, y, cls = "eq") => G(cls, bx(x - 2.5, y - 1.2, 5, 2.4, 9.4), (g) => {
      P_("edges", k.ring("z", [x, y, 0], 1.2, 14) + s3([x, y, 0], [x, y, 5.6]), g);
      sl(el("g", { class: "scr" }, g), x - 2.5, y - .4, 5, .8, 3.6, 5.6, .2);
      P_("ecg", k.pathOf([[-1.9, 7.2], [-1, 7.2], [-.6, 8.4], [-.1, 6.3], [.4, 7.7], [.8, 7.2], [1.9, 7.2]].map(([dx, z]) => k.iso(x + dx, y + .4, z)), false), g);
    });
    // Un lit, tête au fond (vers -y) : cadre, matelas, oreiller. Le patient s'y assoit, dossier relevé.
    let bedUnit = (x, y, cls = "") => {
      const g = el("g", { class: "bed" + cls });
      sl(g, x, y - 1, 9, 1, 5.4, 0, .3);
      sl(g, x, y, 9, 19, BED_H, 0, 1);
      P_("etch", k.outline(x + .9, y + .9, 7.2, 17.2, .8, BED_H) + s3([x + .9, y + 8.2, BED_H], [x + 8.1, y + 8.2, BED_H]), g);
      sl(g, x + 1.7, y + 1.5, 5.6, 3.6, .7, BED_H, 1);
      items.push({ el: g, box: bx(x, y - 1, 9, 20, 5.4) });
      g.c = [x + 4.5, y + 10.5]; // là où le patient s'installe
      return g;
    };
    // Le fauteuil de consultation, dossier au nord.
    let chair = (x, y) => {
      const g = G("bed chair", bx(x - 2.6, y - 3.4, 5.2, 6, 5.4), (g) => { sl(g, x - 2.6, y - 2.6, 5.2, 5.2, SEAT_H, 0, .6); sl(g, x - 2.6, y - 3.4, 5.2, .9, 5.4, 0, .3); });
      g.c = [x, y];
      return g;
    };
    // Le scanner : l'anneau, et sa table qui sort vers l'ouest.
    let scanner = (x, y) => {
      G("eq", bx(x, y, 6, 22, 13), (g) => { sl(g, x, y, 6, 22, 13, 0, 1.6); P_("etch", k.ring("x", [x + 6, y + 11, 6.8], 5.2), g); P_("bore", k.ring("x", [x + 6, y + 11, 6.8], 3.9), g); });
      S("eq", x - 24, y + 8, 24, 6, TABLE_H, 0, 1);
      mark("etch", k.ring("z", [x - 6, y + 11, 0], 21, 48));
    };
    // Une pièce de décor, meublée contre ses murs du fond.
    const decor = (x, y, w, d, v) => {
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
    // Deux cages d'ascenseur, portes à l'est.
    let lift = (x, y, w, d) => {
      floor("core", x, y, w, d);
      for (const i of [0, 1]) {
        const [cx, cy, cw, cd] = [x + 5, y + 4 + i * (d / 2 - 1), w - 12, d / 2 - 7];
        mark("etch", k.quad(cx, cy, cw, cd, 0) + s3([cx, cy, 0], [cx + cw, cy + cd, 0]) + s3([cx + cw, cy, 0], [cx, cy + cd, 0]));
        const [a, b] = [cy + cd / 2 - 6, cy + cd / 2 + 6], f = x + w + T / 2;
        G("lift", bx(f, a, .1, 12, 5), (g) => { P_("door", fX(f, a, b, 0, 4.8), g); P_("edges", s3([f, (a + b) / 2, 0], [f, (a + b) / 2, 4.8]), g); });
      }
    };
    const ambShape = (g, x, y) => {
      sl(g, x, y, 11, 18, 8.4, 1.2, 1); sl(g, x, y + 18, 11, 9, 5.6, 1.2, 1.8);
      P_("band", fX(x + 11, y + .8, y + 17.4, 4.2, 5.6), g);
      P_("wheel", k.ring("x", [x + 11, y + 5, 1.7], 1.7, 16) + k.ring("x", [x + 11, y + 22, 1.7], 1.7, 16), g);
      P_("cross", fX(x + 11, y + 8, y + 10, 6.2, 8.8) + fX(x + 11, y + 7.3, y + 10.7, 7, 8), g);
      sl(el("g", { class: "lamp" }, g), x + 3, y + 14, 5, 2, .9, 9.6, .4);
      return g;
    };
    // Un brancard, dans le sens de la marche ; avec ou sans patient assis dessus. Le patient porté est le même
    // pion qu'à pied : on ne le voit jamais changer. Celui qui pousse est dessiné à part : il marche autour.
    const gurney = (dir, full) => {
      const g = el("g", { class: "gur" }), ax = dir[1] === "x";
      const B = (u0, v0, lu, lv, h, z, r, gg = g) => (ax ? sl(gg, u0, v0, lu, lv, h, z, r) : sl(gg, v0, u0, lv, lu, h, z, r));
      const rider = () => { const f = figure.cloneNode(true), sh = k.shift(0, 0, GZ); f.setAttribute("class", "pt rider"); f.setAttribute("transform", `translate(${sh.x} ${sh.y})`); g.appendChild(f); };
      B(-5, -1.2, 10, 2.4, 2, .4, .2, el("g", { class: "legs" }, g));
      B(-6.5, -2.6, 13, 5.2, .8, 2.5, .5);
      if (full) rider();
      return g;
    };
    let tree = (x, y) => G("tree", bx(x - 4.2, y - 4.2, 8.4, 8.4, 14), (g) => { cyl(el("g", { class: "pot" }, g), x, y, .9, 5); cyl(g, x, y, 4.2, 5, 5); cyl(g, x, y, 2.8, 3.4, 10); });

    // Les abords : trottoir, chaussée et arbres tout autour du bâtiment ; rien n'y gêne les portes.
    let site = (X0, Y0, X1, Y1, clear) => {
      const o = 34, rw = 46, e = 260;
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
    let tiles = (X0, Y0, X1, Y1) => {
      let d = "";
      for (let x = X0 + 12; x < X1; x += 12) d += s3([x, Y0, 0], [x, Y1, 0]);
      for (let y = Y0 + 12; y < Y1; y += 12) d += s3([X0, y, 0], [X1, y, 0]);
      mark("grid", d);
    };
    let zebra = (x, y, w, d) => { let s = ""; for (let u = y + 2; u < y + d - 2; u += 6) s += k.quad(x, u, w, 3, 0); mark("zebra", s); };

    // Le plan, objet par objet, tel que Blender le reconstruit (art/build.py) : chaque appel de premier niveau
    // à un meuble, un mur, un sol est noté avec ses arguments ; ce qu'il dessine à l'intérieur ne l'est pas.
    const props = [];
    let lvl = 0;
    const rec = (t, fn) => (...a) => { if (!lvl) props.push({ t, a: a.map((v) => (typeof v === "number" ? r2(v) : v)) }); lvl++; try { return fn(...a); } finally { lvl--; } };
    G = rec("G", G);
    S = rec("S", S);
    C = rec("C", C);
    floor = rec("floor", floor);
    wall = rec("wall", wall);
    slide = rec("slide", slide);
    bench = rec("bench", bench);
    screen = rec("screen", screen);
    stool = rec("stool", stool);
    plant = rec("plant", plant);
    cabinet = rec("cabinet", cabinet);
    shelf = rec("shelf", shelf);
    ivPole = rec("ivPole", ivPole);
    monitor = rec("monitor", monitor);
    bedUnit = rec("bedUnit", bedUnit);
    chair = rec("chair", chair);
    scanner = rec("scanner", scanner);
    lift = rec("lift", lift);
    tree = rec("tree", tree);
    site = rec("site", site);
    tiles = rec("tiles", tiles);
    zebra = rec("zebra", zebra);

    /* ---------- Les lieux du jeu ----------
       Un lieu est un point d'accroche sur le réseau des couloirs (n) et le chemin qui mène de là à
       l'endroit exact (in, qui finit sur l'endroit). Aller d'un lieu à un autre : on rebrousse le chemin
       du premier, on suit les couloirs, on prend celui du second. */
    seats = []; stands = []; places = [];
    const nodes = {}, edges = [];
    const node = (id, x, y) => (nodes[id] = [x, y]);
    const chain = (...ids) => { for (let i = 1; i < ids.length; i++) edges.push([ids[i - 1], ids[i]]); };
    const at = (n, ...pts) => ({ n, in: pts });
    const seat = (n, ax, sx, c, fy) => seats.push({ at: [sx, c], sit: true, who: null, loc: at(n, [ax, fy], [sx, fy], [sx, c]) });
    // Une place de soin : où le patient s'installe (c, à la hauteur z), d'où il y monte (side, au bout de loc),
    // où se tiennent le médecin et l'infirmière.
    const place = (kind, name, g, z, side, loc, doc, ide) => places.push({ kind, name, g, c: g.c, z, side, loc, doc, ide, who: null });

    /* ---------- Le plan : l'accueil à l'ouest, les box au nord, l'imagerie et les consultations au sud ---------- */
    const layout = () => {
      const X0 = -104, Y0 = -150, X1 = 236, Y1 = 174;
      site(X0, Y0, X1, Y1, [[X0 - 22, 58, 34], [X0 - 22, 0, 20], [X0 - 22, -64, 42], [0, Y0 - 22, 18], [0, Y1 + 22, 18]]);
      zebra(X0 - 80, 50, 46, 16);
      mark("bay", k.quad(X0 - 30, 12, 15, 32, 0));
      for (const y of [44, 72, -12, 12]) C("eq", X0 - 8, y, .9, 3.2);

      floor("in", X0, Y0, X1 - X0, Y1 - Y0);
      floor("cor", X0, -12, X1 - X0, 24); floor("cor", -12, Y0, 24, Y1 - Y0); floor("cor", 12, 104, X1 - 12, 24);
      floor("wai", X0, 12, 92, 92);
      floor("crit", X0, -58, 46, 46); floor("uh", X0, Y0, 92, 46); floor("img", 12, 12, 134, 46); floor("cc", 146, 12, 90, 46);
      tiles(X0, Y0, X1, Y1);
      mark("etch", k.outline(X0 + 3, 50, 9, 16, 1, 0) + k.outline(X0 + 3, -7, 7, 14, 1, 0));

      // Façades, puis cloisons quartier par quartier.
      wall(X0, Y0, X0, Y1, [[0, 16], [58, 20]], TF); wall(X0, Y0, X1, Y0, [[0, 14]], TF); wall(X0, Y1, X1, Y1, [[0, 14]], TF); wall(X1, Y0, X1, Y1, [], TF);
      wall(X0, 12, -44, 12); wall(-12, 44, -12, Y1, [[139, 12]]); wall(X0, 104, -12, 104, [[-81, 10], [-35, 10]]); wall(-58, 104, -58, Y1);
      wall(X0, -58, -12, -58); wall(-58, -104, -58, -12, [[-81, 10]]); wall(X0, -12, -58, -12, [[-81, 12]]); wall(X0, -104, -12, -104); wall(-12, Y0, -12, -58, [[-127, 12], [-92, 12]]);
      wall(12, -12, X1, -12, [[34, 12], [68, 12], [102, 12], [136, 12], [190, 12]]); wall(12, -58, X1, -58);
      for (const x of [46, 80, 114, 148]) wall(x, -58, x, -12);
      wall(12, Y0, 12, -12, [[-65, 11], [-99, 11]]); wall(12, -92, 58, -92); wall(12, -126, 58, -126); wall(58, Y0, 58, -58); wall(160, Y0, 160, -58, [[-104, 12]]);
      wall(12, 12, X1, 12, [[24, 12], [123, 12], [169, 12], [214, 12]]); wall(12, 12, 12, Y1, [[81, 12], [116, 20]]); wall(12, 58, X1, 58);
      for (const x of [100, 146, 192]) wall(x, 12, x, 58);
      wall(12, 104, X1, 104, [[81, 12], [127, 12], [173, 12], [216, 12]]); wall(12, 128, X1, 128, [[35, 12], [81, 12], [127, 12], [173, 12], [216, 12]]);
      for (const x of [58, 104, 150, 196]) { wall(x, 58, x, 104); wall(x, 128, x, Y1); }

      // Les couloirs : le grand, d'ouest en est ; le transversal, du nord au sud ; la salle d'attente.
      node("cW", -80, 0); node("cP", -38, 0); node("cH", -22, 0); node("c0", 0, 0);
      for (const x of [34, 68, 102, 123, 136, 169, 214]) node("c" + x, x, 0);
      node("t65", 0, -65); node("cL", 0, -92); node("t99", 0, -99); node("t127", 0, -127); node("s30", 0, 30); node("s150", 0, 160);
      node("wC", -36, 28); node("wB", -70, 28);
      chain("cW", "cP", "cH", "c0", "c34", "c68", "c102", "c123", "c136", "c169", "c214"); chain("c0", "t65", "cL", "t99", "t127"); chain("c0", "s30", "s150"); chain("cH", "wC", "wB");

      // L'accueil : portes vitrées, banque d'accueil à deux postes, bancs.
      S("glass", X0 - .3, 48, .6, 6, H - .8); S("glass", X0 - .3, 62, .6, 6, H - .8);
      S("glass", X0 - .3, -8, .6, 4.5, H - .8); S("glass", X0 - .3, 3.5, .6, 4.5, H - .8);
      S("eq", -98, 19, 26, 5, 4.2, 0, .4); screen(-91, 21.4, 4.2); screen(-80, 21.4, 4.2);
      S("scr", -64, 12.9, 12, .5, 3, 2.2, .1);
      plant(-48.5, 17); plant(-17, 49.5); plant(-99, 99);
      for (const c of [34, 46, 70, 84]) for (const x0 of [-97, -62]) bench(x0, c).forEach(([sx], i) => {
        const ax = x0 === -97 || i === 0 ? -70 : -36;
        seat(ax === -70 ? "wB" : "wC", ax, sx, c, c + 5.4);
      });
      for (const y of [62, 70, 78, 86, 94]) for (const x of [-30, -24, -18]) stands.push({ at: [x, y], who: null, loc: at("wC", [-36, y], [x, y]) });
      decor(X0, 104, 46, 70, 1); decor(-58, 104, 46, 70, 2);

      // Le poste de soins, au carrefour : les médecins devant, les infirmières derrière le comptoir.
      S("eq", -46, -19, 32, 5, 4.2, 0, .4); S("eq", -19, -54, 5, 35, 4.2, 0, .4);
      screen(-38, -16.6, 4.2); screen(-26, -16.6, 4.2); screen(-16.6, -40, 4.2, false);
      shelf(-56, -57, 26, 4); S("eq", -53, -46, 6, 9, 4, 0, .5);
      lift(-58, -104, 46, 46);
      decor(X0, -104, 46, 46, 0);

      // Le déchocage (SAUV) : deux places, scopes, chariot d'urgence.
      [[-100, -86.5, -97, -90.5], [-76, -62.5, -73, -66.5]].forEach(([x, sx, dx, ix], i) => {
        const g = bedUnit(x, -55.2);
        monitor(sx - 1.5, -55); if (i) ivPole(-82.6, -54);
        place("sauv", "Déchocage " + (i + 1), g, BED_H, [sx, -45], at("cW", [-81, -20], [sx, -20], [sx, -45]), at("cW", [-81, -20], [dx, -20], [dx, -30]), at("cW", [-81, -20], [ix, -22], [ix, -30]));
      });
      S("eq", -102, -23, 5, 8, 4.4, 0, .4);
      slide(true, -12, -98.5);

      // L'UHCD : quatre lits où l'on attend une place à l'étage, ouverte ou fermée selon l'équipe.
      for (let i = 0; i < 4; i++) {
        const x = -98 + 22 * i, g = bedUnit(x, -146);
        monitor(x + 11.8, -145.6);
        place("uhcd", "UHCD " + (i + 1), g, BED_H, [x + 13.5, -136], at("t127", [-18, -118], [x + 13.5, -118], [x + 13.5, -136]), null, null);
      }
      S("eq", -40, -110, 18, 5, 3.6, 0, .3); screen(-31, -108, 3.6);

      // Les box. Rangée du couloir principal, porte au sud ; le brancard se range le long du lit.
      for (let i = 0; i < 4; i++) {
        const x0 = 12 + 34 * i, g = bedUnit(x0 + 5, -56), n = "c" + (x0 + 22);
        ivPole(x0 + 2.7, -54.4); monitor(x0 + 16.8, -54.6); cabinet(x0 + 21.5, -57, 10, 4.6);
        mark("rail", poly([[x0 + 19.6, -57], [x0 + 19.6, -32], [x0 + 1, -32]]));
        slide(true, -12, x0 + 4.5);
        place("box", "Box " + (i + 1), g, BED_H, [x0 + 17.5, -45], at(n, [x0 + 22, -28], [x0 + 17.5, -28], [x0 + 17.5, -45]), at(n, [x0 + 22, -28], [x0 + 9.5, -31]), at(n, [x0 + 22, -28], [x0 + 25, -38]));
      }
      // Les box du couloir transversal, porte à l'ouest.
      for (let j = 0; j < 2; j++) {
        const y0 = -92 - 34 * j, yd = y0 + 27, g = bedUnit(30, y0 + 2.8), n = j ? "t99" : "t65";
        ivPole(27.6, y0 + 4.4); monitor(41.8, y0 + 4.2); cabinet(46.5, y0 + 1.8, 10, 4.6);
        mark("rail", poly([[44.6, y0 + 1], [44.6, y0 + 24.5], [26, y0 + 24.5]]));
        slide(false, 12, yd - 17);
        place("box", "Box " + (5 + j), g, BED_H, [42.5, y0 + 14], at(n, [12, yd], [42.5, yd], [42.5, y0 + 14]), at(n, [12, yd], [34.5, y0 + 26]), at(n, [12, yd], [50, yd], [50, y0 + 16]));
      }
      shelf(15, Y0 + 2.2, 38, 4); shelf(53, Y0 + 8, 4, 12);

      // L'imagerie, en face des box : le scanner et sa console ; la radio.
      scanner(92, 28); S("eq", 40, 13.6, 16, 5, 3.6, 0, .3); screen(45, 15.6, 3.6); screen(52, 15.6, 3.6);
      cabinet(14, 46, 4.6, 10);
      S("eq", 112, 44, 24, 6, TABLE_H, 0, 1); S("eq", 140, 44, 3.5, 6, 12, 0, .5); S("eq", 102.6, 20, 2.6, 12, 10, 0, .3);
      S("eq", 130, 14, 12, 5, 3.6, 0, .3); screen(136, 16, 3.6);
      mark("etch", k.outline(110, 42, 28, 10, 1, 0));

      // Les consultations du circuit court : un bureau, un fauteuil, un divan d'examen.
      for (const [x0, dx] of [[146, 169], [192, 214]]) {
        S("eq", x0 + 8, 34, 14, 6, 3.6, 0, .3); screen(x0 + 15, 36, 3.6); stool(x0 + 15, 47);
        bedUnit(x0 + 31, 31, " dim");
        const g = chair(x0 + 15, 27.5);
        place("cc", "Consultation " + (x0 === 146 ? 1 : 2), g, SEAT_H, [x0 + 15, 21], at("c" + dx, [dx, 21], [x0 + 15, 21]), at("c" + dx, [dx, 21], [x0 + 4, 21], [x0 + 4, 44], [x0 + 15, 44]), null);
      }

      // L'IRM, la réserve et le reste du décor.
      G("eq", bx(84, -120, 6, 22, 13), (g) => { sl(g, 84, -120, 6, 22, 13, 0, 1.6); P_("etch", k.ring("x", [90, -109, 6.8], 5.2), g); P_("bore", k.ring("x", [90, -109, 6.8], 3.9), g); });
      S("eq", 90, -112, 24, 6, 3.6, 0, 1); mark("etch", k.ring("z", [98, -109, 0], 26, 48));
      S("eq", 128, -74, 22, 6, 3.6, 0, .3); screen(134, -72, 3.6); screen(143, -72, 3.6); stool(139, -66);
      decor(160, Y0, 76, 92, 1);
      shelf(151, -57, 80, 4); shelf(160, -42, 30, 4); shelf(160, -30, 30, 4); S("eq", 200, -40, 22, 6, 4, 0, .3);
      [3, 0, 3, 0, 1].forEach((v, i) => decor(12 + 46 * i, 58, i < 4 ? 46 : 40, 46, v));
      [0, 2, 3, 0, 1].forEach((v, i) => decor(12 + 46 * i, 128, i < 4 ? 46 : 40, 46, v));

      label(-58, 14, "ACCUEIL"); label(-81, -58, "DÉCHOCAGE"); label(-58, -150, "UHCD"); label(-35, -58, "POSTE DE SOINS");
      for (let i = 0; i < 4; i++) label(29 + 34 * i, -58, "BOX " + (i + 1));
      label(12, -75, "BOX 5"); label(12, -109, "BOX 6");
      label(56, 12, "SCANNER"); label(123, 12, "RADIO"); label(169, 12, "CONSULTATION 1"); label(214, 12, "CONSULTATION 2"); label(110, -150, "IRM"); label(192, -58, "PHARMACIE");

      return {
        bounds: [X0 - 90, Y0 - 50, X1 + 50, Y1 + 50],
        street: { far: [X0 - 96, 58], start: [X0 - 26, 58] },
        // La file de l'accueil, de la banque jusqu'à la porte ; puis les deux postes de tri.
        Q: [[-72, 29], [-70, 35], [-70, 41], [-70, 47], [-70, 53], [-76, 58], [-82, 58], [-88, 58], [-94, 58]],
        desk: [-91, -80].map((x) => ({ by: null, face: 2, loc: at("wB", [-68, 16], [x, 15.6]), tri: [x, 28], triLoc: at("wB", [-72, 28], [x, 28]) })),
        poste: [[-44, -9.5], [-36, -9.5], [-28, -9.5], [-20, -9.5], [-40, -5], [-32, -5]].map((q) => ({ by: null, face: 6, loc: at("cP", q) })),
        ides: [[-42, -22.6], [-34, -22.6], [-26, -22.6], [-40, -33], [-32, -33], [-24, -33]].map(([x, y]) => ({ by: null, face: 2, loc: y > -30 ? at("cP", [-52, -8], [-52, -22], [x, -22], [x, y]) : at("cP", [-52, -8], [-52, -31], [x, -31], [x, y]) })),
        base: [[-5, 40], [5, 40], [-5, 70], [5, 70]].map(([x, y]) => ({ by: null, dir: "+y", loc: at("s30", [x, y]) })),
        lift: at("cL", [-4, -92], [-32, -92]),
        scan: { loc: at("c0", [24, 6], [24, 20], [80, 29]), table: [80, 39] },
        radio: { loc: at("c123", [123, 24], [124, 37]), table: [124, 47] },
        spawn: at("s150", [0, 176], [0, 206]),
        exit: at("cW", [-94, 2], [X0, 2], [X0 - 26, 2], [X0 - 96, 2]),
        // Les ambulances descendent la rue et se rangent sur l'une des deux aires du parvis (sinon elles attendent
        // le long du trottoir, moteur tournant). L'équipage sort le brancard par l'arrière, le pousse dans le couloir,
        // attend une place avec son patient, l'installe, puis revient charger le brancard vide et repart.
        amb: {
          start: [X0 - 48, Y0 - 260],
          hold: [[X0 - 48, -220], [X0 - 48, -290]].map(([x, y]) => ({ by: null, x, y })),
          bays: [
            { by: null, cy: 38, stop: [X0 - 28, 14], app: [[X0 - 48, -34], [X0 - 28, 6], [X0 - 28, 14]], out: [[X0 - 28, 22], [X0 - 48, 64], [X0 - 48, Y1 + 260]],
              inside: [X0 - 22.5, 20], rear: [X0 - 22.5, 8], walk: [[X0 - 22.5, -3], [X0 + 3, -3], [X0 + 4, 7.5]] },
            { by: null, cy: -62, stop: [X0 - 28, -86], app: [[X0 - 48, -134], [X0 - 28, -94], [X0 - 28, -86]], out: [[X0 - 28, -78], [X0 - 48, -36], [X0 - 48, Y1 + 260]],
              inside: [X0 - 22.5, -80], rear: [X0 - 22.5, -92], walk: [[X0 - 22.5, -98], [X0 - 11.5, -98], [X0 - 11.5, -30], [X0 - 18, -20], [X0 - 18, -3], [X0 + 3, -3], [X0 + 4, 7.5]] },
          ].map((b) => ({ ...b, loc: at("cW", ...b.walk.slice().reverse(), b.rear) })),
          // Garés dans le sens du couloir, le long du mur : l'un derrière l'autre.
          parks: [-58, -86].map((x) => ({ by: null, x, loc: at("cW", [x, 7.5]) })),
        },
        speed: 52,
      };
    };

    L = layout();
    L.props = props;
    L.nodes = nodes;
    L.lanes = new Set(Object.keys(nodes).filter((id) => !id.startsWith("w")));
    // Le plus court chemin entre deux accroches, calculé une fois (Floyd–Warshall sur une vingtaine de points).
    {
      const ids = Object.keys(nodes), n = ids.length, D = ids.map(() => Array(n).fill(Infinity)), N = ids.map(() => Array(n).fill(-1));
      ids.forEach((_, i) => { D[i][i] = 0; N[i][i] = i; });
      for (const [a, b] of edges) { const i = ids.indexOf(a), j = ids.indexOf(b), d = Math.hypot(nodes[a][0] - nodes[b][0], nodes[a][1] - nodes[b][1]); D[i][j] = D[j][i] = d; N[i][j] = j; N[j][i] = i; }
      for (let m = 0; m < n; m++) for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) if (D[i][m] + D[m][j] < D[i][j]) { D[i][j] = D[i][m] + D[m][j]; N[i][j] = N[i][m]; }
      L.next = {};
      ids.forEach((a, i) => { L.next[a] = {}; ids.forEach((b, j) => { if (N[i][j] >= 0) L.next[a][b] = ids[N[i][j]]; }); });
    }
    {
      const [x0, y0, x1, y1] = L.bounds, cs = [k.iso(x0, y0), k.iso(x1, y0), k.iso(x0, y1), k.iso(x1, y1)];
      L.view = [Math.min(...cs.map((c) => c[0])), Math.min(...cs.map((c) => c[1])), Math.max(...cs.map((c) => c[0])), Math.max(...cs.map((c) => c[1]))];
    }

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
      const atG = (i, j) => (i >= 0 && j >= 0 && i < nx && j < ny ? own[j * nx + i] : -1);
      const parts = walls.map(() => ({ left: "", right: "", edges: "", top: "" }));
      for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) {
        const p = atG(i, j); if (p < 0) continue;
        const q = parts[p], [x0, x1, y0, y1] = [xs[i], xs[i + 1], ys[j], ys[j + 1]];
        q.top += k.quad(x0, y0, x1 - x0, y1 - y0, H);
        if (atG(i, j + 1) < 0) { q.left += fY(x0, x1, y1, 0, H); q.edges += s3([x0, y1, 0], [x1, y1, 0]) + s3([x0, y1, H], [x1, y1, H]); }
        if (atG(i + 1, j) < 0) { q.right += fX(x1, y0, y1, 0, H); q.edges += s3([x1, y0, 0], [x1, y1, 0]) + s3([x1, y0, H], [x1, y1, H]); }
        if (atG(i, j - 1) < 0) q.edges += s3([x0, y0, H], [x1, y0, H]);
        if (atG(i - 1, j) < 0) q.edges += s3([x0, y0, H], [x0, y1, H]);
      }
      for (let j = 0; j <= ny; j++) for (let i = 0; i <= nx; i++) {
        const [a, b, c] = [atG(i - 1, j - 1), atG(i, j - 1), atG(i - 1, j)], [A, Bb, Cc] = [a >= 0, b >= 0, c >= 0];
        if (atG(i, j) >= 0 || !(A || Bb || Cc) || (A && Bb && !Cc) || (A && Cc && !Bb)) continue;
        parts[A ? a : Bb ? b : c].edges += s3([xs[i], ys[j], 0], [xs[i], ys[j], H]);
      }
      walls.forEach((w, p) => {
        const q = parts[p], g = el("g", { class: "wall" });
        P_("left", q.left, g); P_("right", q.right, g); P_("cap", q.top, g); P_("edges", q.edges, g);
        items.push({ el: g, box: w });
      });
    }

    /* ---------- Le tri en profondeur ---------- */
    // Tout ce qui ne bouge pas est trié une fois ; ce qui bouge vient s'y glisser à chaque image.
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
      // Kahn, avec un tas sur la somme des centres : le premier libre le plus au fond passe d'abord.
      st = [];
      const heap = [], lt = (a, b) => items[a].sum < items[b].sum;
      const push_ = (i) => { heap.push(i); for (let c = heap.length - 1; c > 0;) { const p = (c - 1) >> 1; if (!lt(heap[c], heap[p])) break; [heap[c], heap[p]] = [heap[p], heap[c]]; c = p; } };
      const pop_ = () => { const top = heap[0], last = heap.pop(); if (heap.length) { heap[0] = last; for (let i = 0; ;) { const l = 2 * i + 1, r = l + 1; let m = i; if (l < heap.length && lt(heap[l], heap[m])) m = l; if (r < heap.length && lt(heap[r], heap[m])) m = r; if (m === i) break; [heap[i], heap[m]] = [heap[m], heap[i]]; i = m; } } return top; };
      for (let i = 0; i < n; i++) if (!deg[i]) push_(i);
      while (st.length < n) {
        let i;
        if (heap.length) i = pop_();
        else { i = -1; for (let j = 0; j < n; j++) if (!done[j] && (i < 0 || items[j].sum < items[i].sum)) i = j; } // un cycle : on le rompt
        if (done[i]) continue;
        done[i] = 1; st.push(items[i]);
        for (const j of adj[i]) if (--deg[j] === 0 && !done[j]) push_(j);
      }
      solids = el("g", { class: "solids" });
      for (const it of st) solids.appendChild(it.el);
      camG.appendChild(solids);
    }
    const tagG = el("g", { class: "tags" }, camG);
    for (const [x, y, text] of tags) { const [ex, ey] = k.iso(x, y, H + 3); const e = el("text", { class: "lbl", x: r2(ex), y: r2(ey) }, tagG); e.textContent = text; }

    /* ---------- Ce qui roule : l'ambulance et les brancards, dessinés une fois à l'origine du monde ---------- */
    ambG = ambShape(el("g", { class: "amb" }), 0, 0);
    tpl = {};
    for (const d of ["+x", "-x", "+y", "-y"]) for (const f of [0, 1]) tpl[d + f] = gurney(d, f);
    nightR = el("rect", { class: "night", x: -1e4, y: -1e4, width: 2e4, height: 2e4 }, svg);

    /* ---------- La partie commence, déjà vivante ---------- */
    populate();
    for (let i = 0; i < warm * 30; i++) tick(1 / 30, true);
  };

  /* ---------- La caméra ----------
     Le plan est dessiné une fois ; la caméra le fait glisser et zoomer. cam.x, cam.y : le point du dessin
     qui se trouve au centre de la zone libre de l'écran (entre les panneaux) ; cam.z : le zoom. */
  const cam = { x: 0, y: 0, z: .7, ox: 0, oy: 0, user: false };
  const applyCam = () => {
    if (!camG) return;
    const [x0, y0, x1, y1] = L.view;
    cam.x = Math.max(x0, Math.min(x1, cam.x)); cam.y = Math.max(y0, Math.min(y1, cam.y));
    camG.setAttribute("transform", `translate(${r2(cam.ox - cam.x * cam.z)} ${r2(cam.oy - cam.y * cam.z)}) scale(${cam.z.toFixed(4)})`);
    svg.style.setProperty("--lz", (1 / cam.z).toFixed(4));
  };
  const zLim = () => [W < 760 ? .5 : .45, 1.8];
  const frame0 = () => {
    // La zone libre : sous l'horloge, au-dessus de l'équipe (et de Pouls sur mobile).
    const pr = plan.getBoundingClientRect(), mobile = W < 760;
    const top = app.querySelector(".hud.tl").getBoundingClientRect().bottom - pr.top + 6;
    const bot = (W < 1100 ? app.querySelector(".pouls").getBoundingClientRect().top : app.querySelector(".team").getBoundingClientRect().top) - pr.top - 6;
    cam.ox = W / 2; cam.oy = bot - top > 120 ? (top + bot) / 2 : Hh / 2;
    if (cam.user) return applyCam();
    // L'action : de l'accueil aux box, de l'UHCD à l'imagerie ; sur mobile, l'accueil, le poste et les premiers box.
    const reg = mobile ? [-104, -100, 60, 70] : [-104, -150, 170, 58];
    const cs = [[reg[0], reg[1]], [reg[2], reg[1]], [reg[0], reg[3]], [reg[2], reg[3]]].map(([x, y]) => k.iso(x, y));
    const sx0 = Math.min(...cs.map((c) => c[0])), sx1 = Math.max(...cs.map((c) => c[0])), sy0 = Math.min(...cs.map((c) => c[1])), sy1 = Math.max(...cs.map((c) => c[1]));
    const h = Math.max(120, bot - top), [zMin, zMax] = zLim();
    cam.z = Math.max(zMin, Math.min(zMax, Math.min((W - 24) / (sx1 - sx0), h / (sy1 - sy0))));
    cam.x = (sx0 + sx1) / 2; cam.y = (sy0 + sy1) / 2;
    if (mobile) { const f = k.iso(-30, -20); cam.x = f[0]; cam.y = f[1]; }
    applyCam();
  };
  const resize = () => {
    const rc = plan.getBoundingClientRect(), bw = Math.round(rc.width), bh = Math.round(rc.height);
    if (bw < 60 || bh < 60) return;
    W = bw; Hh = bh;
    svg.setAttribute("viewBox", `0 0 ${W} ${Hh}`);
    frame0();
  };
  const zoomAt = (sx, sy, nz) => {
    const [zMin, zMax] = zLim();
    nz = Math.max(zMin, Math.min(zMax, nz));
    const wx = cam.x + (sx - cam.ox) / cam.z, wy = cam.y + (sy - cam.oy) / cam.z;
    cam.z = nz; cam.x = wx - (sx - cam.ox) / nz; cam.y = wy - (sy - cam.oy) / nz;
    cam.user = true; applyCam();
  };
  // Où se trouve à l'écran (dans le cadre) un point du monde.
  const toScreen = (x, y, z) => { const [px, py] = k.iso(x, y, z); return [cam.ox + (px - cam.x) * cam.z, cam.oy + (py - cam.y) * cam.z]; };

  /* ---------- Le jeu ----------
     Toutes les durées du service sont celles du moteur de Pouls (pouls.js), en minutes d'horloge ;
     les trajets, eux, se font à pied, dans le plan. */
  const MIN = 3;                                  // minutes d'horloge par seconde, à 1×
  const LIE = .5;                                 // secondes pour monter sur un lit ou en descendre
  const V = { doc: 56, ide: 56, iao: 56, br: 46, amb: 40 };
  const PEOPLE = ["doc", "ide", "iao", "br"];
  const NAME = { doc: ["médecin", "médecins"], ide: ["infirmière de box", "infirmières de box"], iao: ["infirmière d'accueil", "infirmières d'accueil"], br: ["brancardier", "brancardiers"], uhcd: ["UHCD", "UHCD"] };
  const ease = (u) => u * u * (3 - 2 * u);
  const sec = (m) => m / MIN;
  const expo = (rate) => -Math.log(1 - Math.random()) / rate;
  const dist = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);
  const end = (loc) => loc.in[loc.in.length - 1];
  const mult = (tt, known = false) => evs.reduce((m, e) => (e.f && tt >= e.t && tt < e.end && (!known || e.ann <= clock) ? m * e.f : m), 1);
  const rate = (share) => P.LAMBDA[hourOf(clock)] * mult(clock) / 60 * MIN * share; // arrivées par seconde simulée

  // D'un lieu à un autre, par les couloirs ; lane écarte les marcheurs les uns des autres.
  const route = (a, b, lane = 0) => {
    const out = a.in.slice(0, -1).reverse().map((q) => [...q]);
    for (let id = a.n, guard = 0; id && guard < 40; guard++) {
      const [x, y] = L.nodes[id];
      out.push(L.lanes.has(id) ? [x + lane, y + lane] : [x, y]);
      if (id === b.n) break;
      id = L.next[id][b.n];
    }
    for (const q of b.in) out.push([...q]);
    return out;
  };
  const plen = (from, path) => { let d = 0, [x, y] = from; for (const [px, py] of path) { d += Math.hypot(px - x, py - y); x = px; y = py; } return d; };
  const eta = (a, path, v) => plen([a.x, a.y], path) / v * MIN; // minutes d'horloge pour parcourir path

  // Un acteur : il suit un chemin, glisse d'un endroit à un autre (lit, brancard, table), ou attend ;
  // then est appelé quand c'est fini.
  const mk = (kind, x, y, extra) => { const a = { kind, x, y, z: 0, path: [], seq: ++seq, lane: 0, age: 0, then: null, until: 0, ...extra }; ags.push(a); return a; };
  const go = (a, path, then = null) => { a.path = path; a.then = then; a.until = 0; };
  const wait = (a, s, then = null) => { a.until = t + s; a.then = then; };
  const slide = (a, to, z1, then = null, dur = LIE) => { a.sl = { x0: a.x, y0: a.y, z0: a.z, x1: to[0], y1: to[1], z1, t0: t, dur }; a.then = then; a.until = 0; };
  const kill = (a) => { const i = ags.indexOf(a); if (i >= 0) ags.splice(i, 1); if (a.g) a.g.remove(); if (a.pu) a.pu.g.remove(); a.dead = true; if (sel === a) sel = null; if (hov === a) hov = null; };

  const person = (cls, x, y, extra) => { const g = figure.cloneNode(true); g.setAttribute("class", cls); const a = mk("walk", x, y, { g, ...extra }); a.ring = g.querySelector(".pr"); return a; };
  const patient = (info, x, y) => person("pt", x, y, { info, grav: 0, v: L.speed * (.9 + .2 * Math.random()) * (info.age > 80 ? .8 : 1), lane: -4 + 9 * Math.random(), st: "in", pt: true, img: [] });
  const showGrav = (p) => { p.grav = p.info.grav; p.g.classList.add("g" + p.grav); };
  const PUSH = 12.6; // le pousseur, à cette distance du centre du brancard : juste derrière ses poignées
  const axis = (dir) => (dir[1] === "x" ? [dir[0] === "+" ? 1 : -1, 0] : [0, dir[0] === "+" ? 1 : -1]);
  const cart = (role, x, y, dir) => {
    const g = figure.cloneNode(true), [ux, uy] = axis(dir);
    g.setAttribute("class", "pt staff " + role);
    return mk("gur", x, y, { role, dir, h: Math.atan2(uy, ux), v: V[role], rider: null, key: "", st: "in", pu: { g, x: x - ux * PUSH, y: y - uy * PUSH } });
  };
  // Le pousseur se tient derrière le brancard ; quand celui-ci change de sens, il en fait le tour à pied.
  // Le point du chemin à une distance donnée devant : on vise un peu plus loin, et les virages s'arrondissent.
  const lookAt = (o, dd) => {
    let x = o.x, y = o.y, rem = dd;
    for (const [px, py] of o.path) { const sg = Math.hypot(px - x, py - y); if (sg >= rem) return [x + (px - x) / sg * rem, y + (py - y) / sg * rem]; rem -= sg; x = px; y = py; }
    return [x, y];
  };
  // Le brancard a un cap : il pivote peu à peu vers la suite du chemin ; le pousseur reste derrière ses poignées,
  // l'équipier (ambulance) marche à l'avant, sur le côté.
  const push = (G, dt) => {
    let want = G.h;
    if (G.path.length) { const [lx, ly] = lookAt(G, 8); if (Math.hypot(lx - G.x, ly - G.y) > .6) want = Math.atan2(ly - G.y, lx - G.x); }
    else { const [ux, uy] = axis(G.dir); want = Math.atan2(uy, ux); }
    let d = want - G.h; d = Math.atan2(Math.sin(d), Math.cos(d));
    G.turn = Math.abs(d);
    G.h += Math.sign(d) * Math.min(Math.abs(d), 3.4 * dt);
    const c = Math.cos(G.h), s_ = Math.sin(G.h);
    G.pu.x = G.x - c * PUSH; G.pu.y = G.y - s_ * PUSH;
    if (G.mate) {
      const side = G.path.length ? 1 : 0;
      const tx = G.x + c * (6 + 2 * side) + s_ * 5.4, ty = G.y + s_ * (6 + 2 * side) - c * 5.4;
      G.mate.x += (tx - G.mate.x) * Math.min(1, 9 * dt); G.mate.y += (ty - G.mate.y) * Math.min(1, 9 * dt);
    }
  };
  // La priorité : la gravité, et l'attente déjà faite (trois quarts d'heure d'attente valent un cran de gravité).
  const AGE = 45;
  const prio = (a, b) => (b.grav * AGE + clock - b.c0) - (a.grav * AGE + clock - a.c0) || a.c0 - b.c0;
  // Les durées vraiment mesurées dans le plan, en minutes d'horloge : de quoi caler le moteur de Pouls.
  const meter = {};
  const note = (k2, m) => { const e = meter[k2] || (meter[k2] = { n: 0, s: 0 }); e.n++; e.s += m; };
  const newDay = () => ({ from: clock, arr: 0, seen: 0, w: 0, psa: 0, hosp: 0, uhcd: 0, home: 0, worst: 0, worstH: 0, cost: 0 });
  ds = newDay();

  /* ---------- L'équipe ---------- */
  const homes = (role) => (role === "doc" ? L.poste : role === "ide" ? L.ides : role === "iao" ? L.desk : L.base);
  const freeSpot = (role) => homes(role).find((s) => !s.by) || homes(role)[0];
  const hire = (role, home) => {
    const sp = freeSpot(role), [hx, hy] = end(sp.loc), [sx, sy] = end(L.spawn);
    const a = role === "br" ? cart("br", sx, sy, sp.dir) : person("pt staff " + role, sx, sy, { v: V[role] });
    a.role = role; a.spot = sp; sp.by = a;
    const settle = () => { a.at = sp.loc; a.st = role === "iao" ? "desk" : "idle"; };
    if (home) { a.x = hx; a.y = hy; a.age = 9; if (a.pu) { const [ux, uy] = axis(a.dir); a.h = Math.atan2(uy, ux); a.pu.x = hx - ux * PUSH; a.pu.y = hy - uy * PUSH; } settle(); }
    else { a.at = L.spawn; a.st = "come"; a.fade = true; go(a, route(L.spawn, sp.loc, role === "br" ? 0 : 1), settle); }
  };
  const leave = (a) => {
    if (a.spot) { a.spot.by = null; a.spot = null; }
    a.st = "leave";
    go(a, route(a.at, L.spawn, 1), () => kill(a));
  };
  const goHome = (a) => {
    a.jobEnd = 0;
    if (a.leaving) return leave(a);
    const sp = freeSpot(a.role); sp.by = a; a.spot = sp; a.st = "home";
    go(a, route(a.at, sp.loc, a.role === "br" ? 0 : 1), () => { a.at = sp.loc; a.st = "idle"; if (a.job) { note(a.job, clock - a.t0); a.job = null; } if (a.leaving) leave(a); });
  };
  const idle = (a) => a.st === "idle" || (a.st === "desk" && !a.busy);
  const staffing = () => {
    const h = hourOf(clock);
    for (const role of PEOPLE) {
      const on = ags.filter((a) => a.role === role && !a.leaving), want = sched[role][h];
      for (let i = on.length; i < want; i++) hire(role, false);
      if (on.length > want) {
        const order = on.filter(idle).concat(on.filter((a) => !idle(a)));
        for (let i = 0; i < on.length - want; i++) { const a = order[i]; a.leaving = true; if (idle(a)) leave(a); }
      }
    }
  };
  const uhcdOpen = () => !!sched.uhcd[hourOf(clock)];

  /* ---------- Le parcours du patient ---------- */
  const qAt = (i) => L.Q[Math.min(i, L.Q.length - 1)];
  const walkIn = () => {
    const p = patient(trace(Math.random, false), ...L.street.far);
    p.c0 = clock + MIN * dist(L.street.far, L.street.start) / p.v; // l'heure où il passe la porte
    p.st = "q"; p.fade = true; ds.arr++;
    deskQ.push(p);
    go(p, [[...L.street.start], ...L.Q.slice(Math.min(deskQ.length - 1, L.Q.length - 1)).reverse().map((q) => [...q])]);
  };
  // L'accueil : l'infirmière libre prend le premier de la file ; la file avance d'une place.
  const desk = () => {
    for (const n of ags) {
      if (n.role !== "iao" || n.st !== "desk" || n.busy || n.leaving) continue;
      const p = deskQ[0];
      if (!p || p.path.length || dist([p.x, p.y], L.Q[0]) > .6) break;
      deskQ.shift();
      deskQ.forEach((q, i) => { const a = qAt(i + 1), b = qAt(i); if (a !== b) q.path.push([...b]); });
      n.busy = p; p.st = "toTri";
      const sp = n.spot;
      go(p, [[...sp.tri]], () => {
        p.st = "tri"; p.prog = { t0: t, dur: sec(P.TRI) };
        wait(p, sec(P.TRI), () => { p.prog = null; n.busy = null; triaged(p, sp); if (n.leaving) leave(n); });
      });
    }
  };
  const triaged = (p, sp) => {
    showGrav(p); p.st = "toSeat";
    const free = seats.filter((s) => !s.who), s = free.length ? free[Math.floor(Math.random() * free.length)] : stands.find((s) => !s.who) || stands[Math.floor(Math.random() * stands.length)];
    s.who = p; p.seat = s;
    go(p, route(sp.triLoc, s.loc, p.lane), () => { p.st = "wait"; if (s.sit) slide(p, s.at, SEAT_H, null, .25); });
  };
  // Trop long : un vert ou un jaune finit par repartir sans avoir vu de médecin.
  const psaLeave = (p) => {
    const s = p.seat; p.st = "psa"; ds.psa++; log.push({ c0: p.c0, w: clock - p.c0, psa: true });
    toast(`${who_(p)} repart sans avoir vu de médecin, après ${fmt(clock - p.c0)} d'attente.`, "bad");
    const out = () => { s.who = null; p.seat = null; go(p, route(s.loc, L.exit, p.lane), () => kill(p)); };
    if (p.z > 0) slide(p, [p.x, p.y], 0, out, .2); else out();
  };
  const freeOf = (kind) => places.filter((x) => x.kind === kind && !x.who);
  // Une place se libère : le plus grave passe d'abord, puis celui qui attend depuis le plus longtemps.
  // Les verts vont en consultation ; un vert prend un box s'il en reste deux libres et que personne d'autre n'en attend.
  const callPlaces = () => {
    const cand = [];
    for (const a of ags) {
      const p = a.kind === "gur" ? (a.st === "park" ? a.rider : null) : a.st === "wait" && !a.sl ? a : null;
      if (p) cand.push({ a, p, area: areaOf(p.info) });
    }
    if (!cand.length) return;
    cand.sort((x, y) => prio(x.p, y.p));
    const boxWait = cand.some((c) => c.area === "box");
    for (const c of cand) {
      if (c.area !== "sauv" && t < nextCall) continue;
      let pl = null;
      if (c.area === "sauv") pl = freeOf("sauv")[0] || freeOf("box")[0];
      else if (c.area === "box") pl = freeOf("box")[0];
      else { const fb = freeOf("box"); pl = freeOf("cc")[0] || (fb.length > 1 && !boxWait ? fb[0] : null); }
      if (!pl) continue;
      if (c.area !== "sauv") nextCall = t + .45;
      toPlace(c.a, c.p, pl);
    }
  };
  const toPlace = (a, p, pl) => {
    pl.who = p; p.place = pl; p.req = t;
    const arrive = () => { p.st = "in"; p.inBed = true; if (pl.kind === "cc") p.ideDone = true; };
    if (a.kind === "gur") {
      a.st = "toBox"; if (a.park) { a.park.by = null; a.park = null; }
      const path = route(a.at, pl.loc); p.eta = clock + eta(a, path, a.v);
      go(a, path, () => unload(a, pl.c, pl.z, arrive, () => crewOut(a, pl)));
    } else {
      const s = p.seat; s.who = null; p.seat = null; p.st = "toBox";
      const t0 = clock, path = route(s.loc, pl.loc, p.lane); p.eta = clock + eta(p, path, p.v);
      const walk = () => go(p, path, () => { note(pl.kind === "cc" ? "ccwalk" : "walk", clock - t0); p.st = "climb"; slide(p, pl.c, pl.z, arrive); });
      if (p.z > 0) slide(p, [p.x, p.y], 0, walk, .2); else walk();
    }
  };

  // Les médecins : le déchocage, les orange, les résultats prêts, les jaunes, les verts ; à égalité, le plus ancien.
  const docKey = (p) => (p.place.kind === "sauv" ? 0 : p.synQ ? 2 : p.grav === 3 ? 1 : p.grav === 2 ? 3 : 4);
  const ready = (p) => p.pt && p.st === "in" && !p.sl && !p.docOn;
  const callDocs = () => {
    const need = ags.filter((p) => ready(p) && ((!p.examined) || (p.synQ && !p.synDone))).sort((a, b) => docKey(a) - docKey(b) || a.c0 - b.c0);
    for (const d of ags) {
      if (!need.length) return;
      if (d.role !== "doc" || d.leaving || !(d.st === "idle" || d.st === "free")) continue;
      const p = need.shift(), syn = p.examined, pl = p.place;
      p.docOn = d; d.st = "go"; const t0 = clock;
      if (d.spot) { d.spot.by = null; d.spot = null; }
      const path = route(d.at, pl.doc, 1), dur = syn ? P.SYN : P.EXAM[p.grav] * p.info.fe;
      d.jobEnd = p.docEnd = clock + eta(d, path, d.v) + dur;
      go(d, path, () => {
        d.at = pl.doc; d.st = "exam"; if (!syn) seen(p); note("docwalk", clock - t0);
        p.prog = { t0: t, dur: sec(dur) };
        wait(d, sec(dur), () => {
          p.prog = null; p.docOn = null; d.st = "free"; d.freeT = t;
          if (syn) { p.synDone = true; p.synQ = false; } else afterExam(p);
          check(p);
        });
      });
    }
  };
  const seen = (p) => {
    const w = clock - p.c0; p.seen = true; waits.push({ c: clock, w }); if (waits.length > 60) waits.shift();
    log.push({ c0: p.c0, w }); if (log.length > 900) log.shift();
    ds.seen++; ds.w += w;
  };
  const afterExam = (p) => {
    p.examined = true; p.img = [];
    if (p.info.radio) p.img.push(p.grav <= 2 && p.place.kind !== "sauv" ? "radioW" : "radio");
    if (p.info.scan) p.img.push("scan");
    p.need = p.img[0] || null; p.req = t;
  };
  // Les infirmières de box : installer, prendre les constantes, prélever le bilan, faire l'ECG.
  const callIdes = () => {
    const need = ags.filter((p) => p.pt && p.st === "in" && !p.sl && !p.ideDone && !p.ideOn && p.place.kind !== "cc").sort((a, b) => (a.place.kind === "sauv" ? -1 : 0) - (b.place.kind === "sauv" ? -1 : 0) || b.grav - a.grav || a.c0 - b.c0);
    for (const n of ags) {
      if (!need.length) return;
      if (n.role !== "ide" || n.leaving || !(n.st === "idle" || n.st === "free")) continue;
      const p = need.shift(), pl = p.place, t0 = clock;
      p.ideOn = n; n.st = "go";
      if (n.spot) { n.spot.by = null; n.spot = null; }
      const path = route(n.at, pl.ide, 1), dur = P.INST + (p.info.ecg ? P.ECG : 0);
      n.jobEnd = p.ideEnd = clock + eta(n, path, n.v) + dur;
      go(n, path, () => {
        n.at = pl.ide; n.st = "care"; note("idewalk", clock - t0);
        n.prog = { t0: t, dur: sec(dur) };
        wait(n, sec(dur), () => {
          n.prog = null; p.ideOn = null; p.ideDone = true; n.st = "free"; n.freeT = t;
          if (p.info.bio) p.labAt = clock + P.LAB * p.info.fr;
          check(p);
        });
      });
    }
  };
  // Tout est là ? Le médecin revient conclure (s'il y avait des examens), sinon le patient sort tout de suite.
  const check = (p) => {
    if (p.done || !p.examined || p.img.length || p.imgOn || !p.ideDone || p.docOn) return;
    if (p.info.bio && !(p.labAt <= clock)) return;
    if (p.synDone || !tests(p.info)) dispose(p);
    else p.synQ = true;
  };
  const freeUhcd = () => (uhcdOpen() ? freeOf("uhcd")[0] : null);
  const dispose = (p) => {
    p.done = true; p.synQ = false;
    if (!p.info.hosp) return home(p);
    if (p.place.kind === "sauv" || p.grav === 4) { p.need = "rea"; p.req = t; return; }
    if (aval > 0) { aval--; p.need = "hosp"; p.req = t; return; }
    const u = freeUhcd();
    if (u) { u.who = p; p.uhcdTo = u; p.need = "uhcd"; p.req = t; return; }
    p.st = "aval"; p.where = "box"; p.avalT = clock; avalQ.push(p);
  };
  const home = (p) => {
    const pl = p.place; p.st = "getup"; p.inBed = false; ds.home++;
    slide(p, pl.side, 0, () => {
      pl.who = null; p.place = null; p.st = "out";
      go(p, route(pl.loc, L.exit, p.lane), () => kill(p));
    });
  };
  // Un lit d'étage se libère : il va au plus ancien qui l'attend, à l'UHCD ou dans un box.
  const serveAval = () => {
    while (aval > 0 && avalQ.length) {
      const p = avalQ.shift(); aval--;
      p.need = p.where === "uhcd" ? "hospU" : "hosp"; p.req = t; if (p.st === "aval") p.st = "in";
    }
    // L'UHCD rouvre une place : le plus ancien qui attend dans un box y descend.
    for (let u = freeUhcd(); u && avalQ.some((p) => p.where === "box"); u = freeUhcd()) {
      const p = avalQ.find((q) => q.where === "box");
      avalQ.splice(avalQ.indexOf(p), 1);
      u.who = p; p.uhcdTo = u; p.need = "uhcd"; p.req = t; p.st = "in";
    }
  };
  const imgDone = (p) => { p.imgOn = false; p.img.shift(); p.need = p.img[0] || null; p.req = t; check(p); };

  // La radio à pied : le patient se lève, y va, s'allonge sur la table, revient.
  const walkRadio = (p) => {
    const pl = p.place, R_ = L.radio, t0 = clock; radioBusy = p; p.imgOn = true; p.need = null;
    p.st = "toImg"; p.inBed = false; p.imgEnd = clock + 2 * eta(p, route(pl.loc, R_.loc), p.v) + P.RADIO;
    slide(p, pl.side, 0, () => go(p, route(pl.loc, R_.loc, p.lane), () => slide(p, R_.table, TABLE_H, () => {
      p.st = "img"; p.kind_ = "radio"; const dur = sec(P.RADIO); p.prog = { t0: t, dur };
      wait(p, dur, () => {
        p.prog = null;
        slide(p, end(R_.loc), 0, () => {
          radioBusy = null; p.st = "fromImg";
          go(p, route(R_.loc, pl.loc, p.lane), () => { p.st = "climb"; slide(p, pl.c, pl.z, () => { note("radioW", clock - t0); p.st = "in"; p.inBed = true; imgDone(p); }); });
        });
      });
    })));
  };
  // Les brancardiers : la radio et le scanner (s'ils sont libres), l'étage, la réanimation, l'UHCD.
  const EST = { scan: P.SCAN_TRIP + P.SCAN, radio: P.RADIO_TRIP + P.RADIO, hosp: P.HOSP_TRIP + P.AWAY, rea: P.HOSP_TRIP + P.AWAY, hospU: P.HOSP_TRIP + P.AWAY, uhcd: P.UHCD_TRIP };
  const callBr = () => {
    const key = (p) => p.grav * AGE + (t - p.req) * MIN;
    const jobs = ags.filter((p) => p.pt && p.need && !p.brOn && !p.sl && (p.st === "in" || p.st === "aval" || p.st === "uhcdW")).sort((a, b) => key(b) - key(a));
    for (const p of jobs) {
      if (p.need === "radioW") { if (!radioBusy && p.st === "in") walkRadio(p); continue; }
      if ((p.need === "scan" && scanBusy) || (p.need === "radio" && radioBusy)) continue;
      const G = ags.find((a) => a.role === "br" && a.st === "idle" && !a.leaving);
      if (!G) continue;
      const kind = p.need, pl = p.place;
      if (kind === "scan") scanBusy = p; if (kind === "radio") radioBusy = p;
      if (kind === "scan" || kind === "radio") { p.imgOn = true; p.imgEnd = clock + EST[kind]; }
      p.brOn = G; p.st = p.st === "uhcdW" ? "uhcdW" : "waitBr"; G.t0 = clock; G.job = kind; G.st = "job"; G.jobEnd = clock + EST[kind] + 8;
      if (G.spot) { G.spot.by = null; G.spot = null; }
      go(G, route(G.at, pl.loc), () => {
        G.at = pl.loc;
        load(G, p, () => (kind === "scan" || kind === "radio" ? toImg(G, p, pl, kind) : kind === "uhcd" ? toUhcd(G, p, pl) : toLift(G, p, pl)));
      });
    }
  };
  // Du lit au brancard, du brancard au lit : le patient glisse ; une fois dessus, c'est le brancard qui le porte.
  const load = (G, p, then) => { p.st = "ride"; p.inBed = false; slide(p, [G.x, G.y], GZ, () => { p.hidden = true; G.rider = p; then(); }, .6); };
  const unload = (G, to, z, then, after) => {
    const p = G.rider; G.rider = null;
    p.hidden = false; p.x = G.x; p.y = G.y; p.z = GZ; p.st = "climb";
    slide(p, to, z, then, .6);
    wait(G, .7, after);
  };
  const toLift = (G, p, pl) => {
    pl.who = null; p.place = null; p.need = null;
    go(G, route(pl.loc, L.lift), () => {
      // L'ascenseur : le brancard y entre, les portes se referment, il monte ; le brancardier redescend plus tard.
      wait(G, .5, () => {
        G.vanishT = t + .5;
        wait(G, 1.1, () => {
          G.hidden = true; G.rider = null; kill(p); ds.hosp++;
          wait(G, sec(P.AWAY), () => { G.hidden = false; G.vanishT = null; G.at = L.lift; G.age = 0; G.fade = true; goHome(G); });
        });
      });
    });
  };
  const toUhcd = (G, p, pl) => {
    const u = p.uhcdTo; pl.who = null; p.uhcdTo = null;
    go(G, route(pl.loc, u.loc), () => {
      G.at = u.loc;
      unload(G, u.c, BED_H, () => { p.place = u; p.st = "uhcdW"; p.inBed = true; p.need = null; p.brOn = null; p.where = "uhcd"; p.avalT = p.avalT || clock; ds.uhcd++; avalQ.push(p); avalQ.sort((a, b) => a.avalT - b.avalT); serveAval(); }, () => goHome(G));
    });
  };
  const toImg = (G, p, pl, kind) => {
    const room = kind === "scan" ? L.scan : L.radio;
    go(G, route(pl.loc, room.loc), () => {
      G.at = room.loc;
      unload(G, room.table, TABLE_H, () => {
        p.st = "img"; p.kind_ = kind; const dur = sec(kind === "scan" ? P.SCAN : P.RADIO); p.prog = { t0: t, dur };
        wait(p, dur, () => {
          p.prog = null;
          load(G, p, () => {
            if (kind === "scan") scanBusy = null; else radioBusy = null;
            go(G, route(room.loc, pl.loc), () => {
              G.at = pl.loc;
              unload(G, pl.c, pl.z, () => { p.st = "in"; p.inBed = true; p.brOn = null; imgDone(p); }, () => goHome(G));
            });
          });
        });
      });
    });
  };

  // Les ambulances, l'une après l'autre sur l'aire : l'équipage pousse son brancard dans le couloir et y attend
  // une place avec le patient ; l'ambulance repart aussitôt.
  const callAmb = () => {
    if (!L || !ambQ.length || ambQ[0].t > clock) return;
    const bay = L.amb.bays.find((b) => !b.by && !L.amb.hold.some((h) => h.by && h.by.next === b));
    const hold = bay ? null : L.amb.hold.find((h) => !h.by);
    if (!bay && !hold) return;
    const q = ambQ.shift(), [x, y] = L.amb.start;
    const A = { x, y, v: 0, top: 150, state: "in", g: ambG.cloneNode(true), q, h: Math.PI / 2 };
    svg.querySelector(".solids")?.appendChild(A.g);
    A.g.classList.add("siren");
    if (bay) { bay.by = A; A.bay = bay; A.path = bay.app.map((p_) => [...p_]); }
    else { hold.by = A; A.hold = hold; A.state = "hold"; A.path = [[hold.x, hold.y]]; }
    ambs.push(A);
  };
  // Une aire se libère : la première ambulance qui attendait dans la rue s'y range.
  const unhold = () => {
    for (const h of L.amb.hold) {
      const A = h.by; if (!A || A.path.length) continue;
      const bay = L.amb.bays.find((b) => !b.by); if (!bay) return;
      h.by = null; A.hold = null; bay.by = A; A.bay = bay; A.state = "in"; A.path = bay.app.map((p_) => [...p_]);
    }
  };
  // L'équipage : le brancard sort de l'ambulance, entre aux urgences, attend une place dans le couloir.
  const unloadAmb = (A) => {
    const bay = A.bay, sp = L.amb.parks.find((s_) => !s_.by) || L.amb.parks[0], [x, y] = bay.inside;
    const G = cart("amb", x, y, "-y"); G.fade = true; G.amb = A; G.bay = bay;
    G.mate = { x, y, look: "amb2", seq: G.seq + 1 };
    const p = patient(A.q.info, x, y);
    showGrav(p); p.hidden = true; p.c0 = A.q.t; p.st = "amb"; G.rider = p; sp.by = G; G.park = sp; ds.arr++;
    A.crew = G; A.state = "wait";
    go(G, [bay.rear, ...bay.walk, end(sp.loc)].map((q2) => [...q2]), () => { G.st = "park"; G.at = sp.loc; G.dir = "+x"; });
  };
  // Le patient installé, l'équipage ramène son brancard vide à l'ambulance, le charge, monte, et elle repart.
  const crewOut = (G, pl) => {
    const bay = G.bay; G.st = "back";
    go(G, [...route(pl.loc, bay.loc), [...bay.inside]], () => {
      G.vanishT = t;
      wait(G, .7, () => { kill(G); const A = bay.by; if (A) { A.state = "close"; A.leaveT = t + .8; } });
    });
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

  /* ---------- Les événements ----------
     Chaque jour peut apporter un accident de la route (le SAMU prévient une demi-heure avant), une épidémie,
     la fermeture des urgences voisines. Pouls tient compte de ce qui est annoncé. */
  const rollDay = (d) => {
    const base = d * 1440;
    if (d === 0 && !evs.length) {
      // La première soirée : un accident, pour voir le service sous tension.
      evs.push({ kind: "avp", t: base + 18 * 60 + 40, ann: base + 18 * 60 + 5, n: 4, seed: 4242 });
      return;
    }
    if (Math.random() < .55) { const tt = base + (9 + Math.random() * 13) * 60; evs.push({ kind: "avp", t: tt, ann: tt - 35, n: 3 + Math.floor(Math.random() * 3), seed: Math.floor(Math.random() * 1e6) }); }
    if (Math.random() < .2) { const tt = base + (6 + Math.random() * 10) * 60; evs.push({ kind: "flu", t: tt, ann: tt, end: tt + (24 + Math.random() * 24) * 60, f: 1.3 }); }
    if (Math.random() < .2) { const tt = base + (12 + Math.random() * 6) * 60; evs.push({ kind: "near", t: tt, ann: tt - 60, end: tt + 8 * 60, f: 1.2 }); }
  };
  const events = () => {
    const d = Math.floor(clock / 1440);
    if (d !== day) { day = d; for (const dd of [d, d + 1]) if (!rolled.has(dd)) { rolled.add(dd); rollDay(dd); } }
    for (const e of evs) {
      if (!e.said && clock >= e.ann) {
        e.said = true;
        if (e.kind === "avp") toast(`SAMU : accident de la route, ${e.n} victimes, arrivée vers ${hm(e.t)}.`, "ev");
        else if (e.kind === "flu") toast(`Épidémie de grippe : +30 % d'arrivées jusqu'à ${hm(e.end)}.`, "ev");
        else toast(`Les urgences voisines ferment de ${hm(e.t)} à ${hm(e.end)} : +20 % d'arrivées.`, "ev");
        if (!adv || adv.st === "show" || adv.st === "ok") { adv = null; nextAdv = clock; }
      }
      if (e.kind === "avp" && !e.sent && clock >= e.t) { e.sent = true; for (const v of victims(e.seed, e.t, e.n)) ambQ.push({ t: v.t, info: v }); ambQ.sort((a, b) => a.t - b.t); }
    }
    evs = evs.filter((e) => (e.end || e.t) > clock - 1440);
  };
  const known = () => ({
    mult: (tt) => mult(tt, true),
    batch: evs.filter((e) => e.kind === "avp" && e.said && !e.sent).map((e) => ({ t: e.t, n: e.n, seed: e.seed })),
  });

  // Les lits d'étage, libérés au fil des heures (les sorties de l'après-midi).
  const release = () => {
    const h = Math.floor(clock / 60);
    if (relT.h !== h) { relT = []; relT.h = h; const n = P.AVAL[hourOf(clock)]; for (let i = 0; i < n; i++) relT.push(h * 60 + (i + .5) * 60 / n); }
    while (relT.length && clock >= relT[0]) { relT.shift(); aval++; serveAval(); }
  };

  // La scène de départ : l'équipe à son poste, des box occupés à des étapes différentes, quelques patients assis.
  const populate = () => {
    ags = []; deskQ = []; for (const a of ambs) a.g.remove(); ambs = []; scanBusy = null; radioBusy = null; ambQ = []; avalQ = [];
    for (const b of L.amb.bays) b.by = null; for (const h of L.amb.hold) h.by = null; for (const p_ of L.amb.parks) p_.by = null;
    nextArrival = 0; nextAmb = 4 + Math.random() * 6; nextCall = 0;
    for (const role of PEOPLE) for (let i = 0; i < sched[role][hourOf(clock)]; i++) hire(role, true);
    places.forEach((pl, i) => {
      if (pl.kind === "uhcd" || (pl.kind === "box" && i % 3 === 2) || (pl.kind === "sauv" && pl.name.endsWith("2")) || (pl.kind === "cc" && pl.name.endsWith("2"))) return;
      let info = trace(Math.random, pl.kind === "sauv");
      for (let n = 0; n < 500 && areaOf(info) !== pl.kind; n++) info = trace(Math.random, pl.kind === "sauv");
      info.radio = info.scan = false;
      const p = patient(info, ...pl.c);
      showGrav(p); p.c0 = clock - 40 - 60 * Math.random(); p.seen = true; p.z = pl.z; p.place = pl; pl.who = p; p.inBed = true; p.st = "in";
      p.examined = true; p.ideDone = true; p.img = [];
      if (info.bio) p.labAt = clock + 50 * Math.random();
    });
    const free = seats.slice().sort(() => Math.random() - .5);
    for (let i = 0; i < 5; i++) {
      const s = free[i], p = patient(trace(Math.random, false), ...s.at);
      showGrav(p); p.c0 = clock - 50 * Math.random(); p.z = SEAT_H; p.seat = s; s.who = p; p.st = "wait";
    }
  };

  /* ---------- Le temps ---------- */
  const tick = (dt, frozen) => {
    if (!(dt > 0) || !L) return;
    const c0 = clock;
    t += dt; clock += dt * MIN;

    events(); release();
    if (t > nextArrival) { walkIn(); nextArrival = t + expo(rate(1 - P.AMB)); }
    if (t > nextAmb) { ambQ.push({ t: clock, info: trace(Math.random, true) }); nextAmb = t + expo(rate(P.AMB)); }
    callAmb();
    staffing(); desk(); callPlaces(); callDocs(); callIdes(); callBr();
    for (const d of ags) if ((d.role === "doc" || d.role === "ide") && d.st === "free" && t - d.freeT > .15) goHome(d);
    for (const p of ags) {
      if (!p.pt) continue;
      if (p.st === "in" && !p.done) check(p);
      else if (p.st === "wait" && !p.sl && p.c0 + p.info.patience < clock) psaLeave(p);
    }

    for (const a of ags.slice()) {
      if (a.dead) continue;
      a.age += dt;
      if (a.sl) {
        const s = a.sl, u = ease(Math.min(1, (t - s.t0) / s.dur));
        a.x = s.x0 + (s.x1 - s.x0) * u; a.y = s.y0 + (s.y1 - s.y0) * u; a.z = s.z0 + (s.z1 - s.z0) * u;
        if (u < 1) continue;
        a.sl = null;
      } else if (a.path.length) {
        let s = a.v * dt;
        if (a.kind === "walk") {
          // On ne se marche pas dessus : qui trouve un autre marcheur juste devant lui, parti avant lui, attend son tour.
          const [nx, ny] = a.path[0], nd = Math.hypot(nx - a.x, ny - a.y) || 1, ux = (nx - a.x) / nd, uy = (ny - a.y) / nd;
          for (const q of ags) {
            if (q === a || q.kind !== "walk" || q.seq > a.seq || q.hidden || q.sl || !q.path.length) continue;
            const ax = q.x - a.x, ay = q.y - a.y, f = ax * ux + ay * uy;
            if (f > 0 && f < 5.4 && Math.abs(ax * uy - ay * ux) < 4) { s = 0; break; }
          }
        }
        if (a.pu && a.turn > .5) s *= Math.max(.45, 1 - (a.turn - .5) * .5);
        step(a, s);
        if (a.pu) push(a, dt);
        if (a.path.length) continue;
      } else if (a.pu) push(a, dt);
      if (a.then && (!a.until || t >= a.until)) { const f = a.then; a.then = null; a.until = 0; f(); }
    }

    // Les ambulances : elles freinent à l'approche, se rangent, attendent leur équipage, repartent en accélérant.
    for (const A of ambs.slice()) {
      const d = left(A);
      A.v = A.state === "in" || A.state === "hold" ? Math.min(A.top, 6 + 1.6 * d) : A.state === "out" ? Math.min(A.top, A.v + 55 * dt) : 0;
      // Le cap suit la route en douceur, comme un vrai véhicule qui braque.
      if (A.path.length) {
        const [lx, ly] = lookAt(A, 26), want = Math.hypot(lx - A.x, ly - A.y) > 1 ? Math.atan2(ly - A.y, lx - A.x) : A.h;
        let dh = want - A.h; dh = Math.atan2(Math.sin(dh), Math.cos(dh)); A.h += Math.sign(dh) * Math.min(Math.abs(dh), Math.max(.6, A.v / 30) * dt);
      }
      step(A, A.v * dt);
      if (A.state === "in" && !A.path.length) { A.state = "stop"; A.g.classList.remove("siren"); A.leaveT = t + 1.2; }
      else if (A.state === "stop" && t > A.leaveT) unloadAmb(A);
      else if (A.state === "close" && t > A.leaveT) { A.state = "out"; A.path = A.bay.out.map((q2) => [...q2]); A.bay.by = null; A.bay = null; unhold(); }
      else if (A.state === "out" && !A.path.length) { A.g.remove(); ambs.splice(ambs.indexOf(A), 1); }
    }
    unhold();

    // L'attente : la vraie, moyenne des patients vus récemment par un médecin ; ceux qui attendent encore la tirent vers le haut.
    // Les patients vus ces deux dernières heures (au moins les trois derniers).
    let sum = 0, cnt = 0;
    for (let i = waits.length - 1; i >= 0 && (clock - waits[i].c < 120 || cnt < 3); i--) { sum += waits[i].w; cnt++; }
    const avg = cnt ? sum / cnt : 0;
    for (const p of ags) if (p.pt && !p.seen && p.c0 < clock && clock - p.c0 > avg && p.st !== "psa") { sum += clock - p.c0; cnt++; }
    const target = cnt ? sum / cnt : 10;
    waitAvg += (target - waitAvg) * Math.min(1, dt * 1.2);
    if (!Number.isFinite(waitAvg)) waitAvg = target;
    if (hourOf(clock) !== hourOf(c0)) { ds.cost += PEOPLE.concat("uhcd").reduce((s, r) => s + sched[r][hourOf(c0)] * P.COST[r], 0); if (waitAvg > ds.worst) { ds.worst = waitAvg; ds.worstH = hourOf(c0); } }
    if (!frozen) {
      pouls();
      // Le bilan, chaque matin à 8 h.
      if (Math.floor((clock - 480) / 1440) !== Math.floor((c0 - 480) / 1440)) report();
    }
  };

  /* ---------- Le dessin ----------
     Tout ce qui bouge est glissé dans la pile, juste devant ce qu'il cache et derrière ce qui le cache. */
  const sbb = (b) => [k.iso(b.x, b.y + b.d, b.z)[0], k.iso(b.x, b.y, b.z + b.h)[1], k.iso(b.x + b.w, b.y, b.z)[0], k.iso(b.x + b.w, b.y + b.d, b.z)[1]];
  const slotOf = (pb, bb, pad) => {
    const [x0, y0, x1, y1] = [bb[0] - pad, bb[1] - pad, bb[2] + pad, bb[3] + pad];
    let lastB = -1, firstF = -1;
    for (let j = 0; j < st.length; j++) {
      const s = st[j], q = s.bb;
      if (q[0] > x1 || q[2] < x0 || q[1] > y1 || q[3] < y0) continue;
      if (order(s.box, pb) < 0) lastB = j; else if (firstF < 0) firstF = j;
    }
    return firstF >= 0 && firstF <= lastB ? firstF : lastB >= 0 ? lastB + 1 : firstF;
  };
  // Qui passe devant : un plan qui sépare les deux boîtes le dit ; si elles s'interpénètrent (un pion qui frôle
  // le bout d'un mur, un brancard contre un lit), c'est l'axe où elles se recouvrent le moins qui tranche.
  const order = (a, b) => {
    const ox = Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x), oy = Math.min(a.y + a.d, b.y + b.d) - Math.max(a.y, b.y), oz = Math.min(a.z + a.h, b.z + b.h) - Math.max(a.z, b.z);
    const m = Math.min(ox, oy, oz);
    if (m === oz) return a.z + a.h / 2 < b.z + b.h / 2 ? -1 : 1;
    if (m === ox) return a.x + a.w / 2 < b.x + b.w / 2 ? -1 : 1;
    return a.y + a.d / 2 < b.y + b.d / 2 ? -1 : 1;
  };
  const place_ = (g, pb, act) => {
    const bb = sbb(pb);
    let slot = slotOf(pb, bb, 0);
    if (slot < 0) slot = slotOf(pb, bb, 14 * sc);
    act.push({ g, slot: slot < 0 ? st.length : slot, pb });
  };
  const syncAmb = (A) => { const s = k.shift(A.x, A.y, 0); A.g.setAttribute("transform", `translate(${s.x} ${s.y})`); };
  const fadeOut = (a) => (a.path.length === 1 && (dist(a.path[0], end(L.exit)) < 1 || dist(a.path[0], end(L.spawn)) < 1) ? Math.min(1, Math.hypot(a.path[0][0] - a.x, a.path[0][1] - a.y) / 40) : 1);
  const draw = () => {
    if (!solids) return;
    const act = [];
    for (const a of ags) {
      if (a.hidden) { if (a.g && a.g.parentNode) a.g.remove(); if (a.pu && a.pu.g.parentNode) a.pu.g.remove(); continue; }
      if (a.kind === "gur") {
        const key = a.dir + (a.rider ? 1 : 0);
        if (a.key !== key) { const g = tpl[key].cloneNode(true); if (a.g && a.g.parentNode) a.g.replaceWith(g); a.g = g; a.key = key; a.gc = ""; }
        const gc = (a.rider ? "gur g" + a.rider.grav : "gur") + (a.rider && a.rider === sel ? " sel" : "");
        if (a.gc !== gc) { a.g.setAttribute("class", gc); a.gc = gc; }
        const s = k.shift(a.x, a.y, 0);
        a.g.setAttribute("transform", `translate(${s.x} ${s.y})`);
        const o = Math.min(a.fade ? a.age / .5 : 1, fadeOut(a), van(a)).toFixed(2);
        if (a.os !== o) { a.os = o; a.g.setAttribute("opacity", o); a.pu.g.setAttribute("opacity", o); }
        const ps = k.shift(a.pu.x, a.pu.y, 0);
        a.pu.g.setAttribute("transform", `translate(${ps.x} ${ps.y})`);
        place_(a.pu.g, { x: a.pu.x - R, y: a.pu.y - R, z: 0, w: 2 * R, d: 2 * R, h: 8 }, act);
        const ax = a.dir[1] === "x";
        place_(a.g, ax ? { x: a.x - 6.5, y: a.y - 2.6, z: 0, w: 13, d: 5.2, h: a.rider ? 11 : 3.3 } : { x: a.x - 2.6, y: a.y - 6.5, z: 0, w: 5.2, d: 13, h: a.rider ? 11 : 3.3 }, act);
        continue;
      }
      const s = k.shift(a.x, a.y, a.z);
      a.g.setAttribute("transform", `translate(${s.x} ${s.y})`);
      // Un fondu en arrivant de la rue et en la rejoignant ; aucun ailleurs : on monte sur le lit, on en descend.
      const o = Math.min(a.fade ? a.age / .8 : 1, fadeOut(a), van(a)).toFixed(2);
      if (a.os !== o) { a.os = o; a.g.setAttribute("opacity", o); }
      if (a.prog) {
        const f = Math.min(1, (t - a.prog.t0) / a.prog.dur).toFixed(2);
        if (a.pf !== f) { a.pf = f; a.ring.setAttribute("stroke-dasharray", `${f} 1`); }
      }
      const busy = !!a.prog;
      if (a.busy_ !== busy) { a.busy_ = busy; a.g.classList.toggle("busy", busy); }
      const lie = a.z >= 2.8, sit = a.z > .6 && !lie;
      if (a.lie_ !== lie) { a.lie_ = lie; a.g.classList.toggle("lie", lie); }
      if (a.sit_ !== sit) { a.sit_ = sit; a.g.classList.toggle("sit", sit); }
      const se = a === sel || a === hov;
      if (a.se !== se) { a.se = se; a.g.classList.toggle("sel", se); }
      place_(a.g, { x: a.x - R, y: a.y - R, z: a.z, w: 2 * R, d: 2 * R, h: 8 }, act);
    }
    // Un lit se teinte quand un patient y est installé, pas avant, pas après ; l'UHCD fermée s'efface.
    const open = uhcdOpen();
    for (const b of places) {
      const on = !!(b.who && b.who.inBed); if (b.on !== on) b.g.classList.toggle("on", (b.on = on));
      if (b.kind === "uhcd") { const off = !open && !b.who; if (b.off !== off) b.g.classList.toggle("off", (b.off = off)); }
    }
    for (const A of ambs) {
      if (!A.g.parentNode) solids.appendChild(A.g);
      syncAmb(A);
      place_(A.g, { x: A.x, y: A.y, z: 0, w: 11, d: 27, h: 10 }, act);
    }
    act.sort((a, b) => a.slot - b.slot || order(a.pb, b.pb));
    let next = null, ai = act.length - 1;
    for (let j = st.length; j >= 0; j--) {
      while (ai >= 0 && act[ai].slot === j) {
        const g = act[ai--].g;
        if (g.parentNode !== solids || g.nextSibling !== next) solids.insertBefore(g, next);
        next = g;
      }
      if (j > 0) next = st[j - 1].el;
    }
    // La nuit tombe doucement : plus sombre de 22 h à 6 h.
    const hf = (clock % 1440) / 60, n = Math.max(0, Math.min(1, Math.min(hf < 12 ? 7 - hf : hf - 20, 2) / 2)) * .16;
    const nv = n.toFixed(3);
    if (nightR.__n !== nv) { nightR.__n = nv; nightR.setAttribute("opacity", nv); }
  };

  /* ---------- Le rendu Blender ----------
     Une fois les images chargées, le décor et les gens sont ceux de Blender, assemblés par la carte graphique ;
     le dessin vectoriel ne garde que les repères (gravité, soin en cours, attente trop longue, sélection). */
  let glr = null;
  {
    const glc = document.createElement("canvas"); glc.className = "gl"; plan.insertBefore(glc, svg);
    if (!new URLSearchParams(location.search).has("svg"))
      createGL(glc, "/assets/art/", "?v=33").then((r) => { if (r) { glr = r; svg.classList.add("gl"); } }).catch((e) => console.warn("rendu Blender indisponible :", e));
  }
  const FL = 1.21;                                   // le sol du bâtiment, 12 cm au-dessus de la rue
  // Les directions des planches : ND caps réguliers dans le plan du jeu (0 = +x, puis dans le sens des aiguilles à l'écran).
  const TAU = Math.PI * 2;
  const dirOf = (h, nd) => ((Math.round(h / (TAU / nd)) % nd) + nd) % nd;
  const turnTo = (h, want, rate) => { let d = want - h; d = Math.atan2(Math.sin(d), Math.cos(d)); return h + Math.sign(d) * Math.min(Math.abs(d), rate); };
  const lookOf = (a) => a.look || (a.look = a.pt
    ? (a.info.age >= 75 ? ["old1", "old2"][a.seq % 2] : ["pt1", "pt2", "pt3", "pt4", "pt5"][a.seq % 5])
    : a.role === "doc" ? ["doc", "doc2"][a.seq % 2] : a.role === "ide" ? ["ide", "ide2"][a.seq % 2] : a.role);
  // Le sens de la marche (lissé : on tourne, on ne pivote pas d'un coup) et la distance parcourue, qui règle le pas.
  let glT = 0, glDt = 0;
  const moved = (a, x, y) => {
    const dx = x - (a.lx ?? x), dy = y - (a.ly ?? y), d = Math.hypot(dx, dy);
    a.lx = x; a.ly = y;
    if (d > .02) { a.mh = Math.atan2(dy, dx); a.wd = (a.wd || 0) + d; a.mt = t; }
    const go_ = t - (a.mt ?? -9) < .15;
    if (a.mh != null) a.vh = a.vh == null ? a.mh : go_ ? turnTo(a.vh, a.mh, 11 * glDt) : a.vh;
    return go_;
  };
  const lifts = [{ cy: -92, o: 0 }, { cy: -70, o: 0 }];
  const van = (a) => (a.vanishT != null ? Math.max(0, Math.min(1, 1 - (t - a.vanishT) / .6)) : 1);
  const glDraw = () => {
    const now = performance.now() / 1000; glDt = Math.min(.1, glT ? now - glT : 0); glT = now;
    const list = [], shadows = [], ND = glr.nd;
    const spr = (name, kind, h, f, x, y, z, a = 1, s = 1) => {
      const S = glr.sheets[name + (kind === "lie" ? ".lie" : ".std")], fr = S && S.frames[kind] && S.frames[kind][dirOf(h, ND)];
      if (!fr) return;
      const [u, v] = glr.U(x, y, z);
      list.push({ sheet: S, f: fr[f % fr.length], u, v, key: x + y + z, a, s });
    };
    const STRIDE = 18;                                  // un cycle de marche (deux grandes foulées), en unités
    const cyc = (a, n = 12) => Math.floor((a.wd || 0) / STRIDE * n) % n;
    const person_ = (a, name, x, y, op, kid, h, still) => {
      const go_ = moved(a, x, y);
      return go_ ? ["walk", a.vh ?? h, cyc(a)] : ["idle", still ?? a.vh ?? h, 0];
    };
    for (const a of ags) {
      if (a.hidden) continue;
      const op = Math.max(0, Math.min(1, +(a.os ?? 1))) * van(a);
      if (a.kind === "gur") {
        const h = a.h ?? 0, go_ = moved(a, a.x, a.y);
        spr("gur", "gur", h, 0, a.x, a.y, FL, op);
        shadows.push({ x: a.x, y: a.y, z: FL, rx: 9.6, ry: 3.6, h, a: .2 * op });
        if (a.rider) spr(lookOf(a.rider), "lie", h, 0, a.x, a.y, FL, op, a.rider.info.age < 14 ? .75 : 1);
        const P_ = a.pu, pm = moved(P_, P_.x, P_.y) || go_;
        spr(lookOf(a), pm ? "push" : "idle", h, cyc(P_), P_.x, P_.y, FL, op);
        shadows.push({ x: P_.x, y: P_.y, z: FL, rx: 2.7, ry: 2.7, a: .22 * op });
        if (a.mate) {
          const M = a.mate, mg = moved(M, M.x, M.y);
          // Immobile, l'équipier se tourne vers son patient.
          const hm_ = mg ? M.vh ?? h : Math.atan2(a.y - M.y, a.x - M.x);
          spr("amb2", mg ? "walk" : "idle", hm_, cyc(M), M.x, M.y, FL, op);
          shadows.push({ x: M.x, y: M.y, z: FL, rx: 2.7, ry: 2.7, a: .22 * op });
        }
        continue;
      }
      const name = lookOf(a), kid = a.pt && a.info.age < 14 ? .72 : 1;
      if (a.z >= 2.8) {
        // Couché : sur un lit (tête au nord), la table de radio, un brancard.
        moved(a, a.x, a.y);
        const tbl = a.z > 3.45, gz = a.z > 3.25 && !tbl;
        spr(name, "lie", tbl ? 0 : Math.PI / 2, 0, a.x, a.y, FL + (tbl ? .7 : gz ? 0 : -1.2), op, kid);
        continue;
      }
      const home = !a.pt && a.spot && a.at === a.spot.loc && (a.st === "idle" || a.st === "desk");
      let [kind, h, f] = person_(a, name, a.x, a.y, op, kid, Math.PI / 2);
      if (a.z > .6) { kind = "sit"; h = Math.PI / 2; }
      else if (kind === "idle" && home) {
        // À son poste, chacun se tourne vers son plan de travail, doucement.
        a.vh = turnTo(a.vh ?? h, (a.spot.face ?? 2) * Math.PI / 4, 6 * glDt); h = a.vh;
        kind = a.role === "ide" || (a.role === "iao" && a.busy) ? "work" : "idle";
      }
      else if (kind === "idle" && !a.pt && (a.prog || a.busy || a.st === "exam" || a.st === "care")) kind = "work";
      spr(name, kind, h, f, a.x, a.y, FL, op, kid);
      shadows.push({ x: a.x, y: a.y, z: FL, rx: 2.7 * kid, ry: 2.7 * kid, a: .22 * op });
    }
    for (const A of ambs) {
      // À l'échelle réelle (2 × 6 m), le cap lissé par la route ; elle monte sur le parvis en se rangeant.
      const cx = A.x + 4, cy = A.y + 24, h = A.h ?? Math.PI / 2;
      spr("ambu", "drive", h, 0, cx, cy, Math.max(0, Math.min(FL, (cx + 148) / 10 * FL)), 1, 1);
      shadows.push({ x: cx, y: cy, z: 0, rx: 31, ry: 11.5, h, a: .28 });
    }
    // Les portes des deux ascenseurs : elles s'ouvrent quand quelqu'un approche, se referment avant de monter.
    const boxes = [];
    for (const D of lifts) {
      const near = ags.some((a) => !a.hidden && a.vanishT == null && a.x > -34 && a.x < 4 && Math.abs(a.y - D.cy) < 9);
      const busy = ags.some((a) => a.vanishT != null && Math.abs(a.y - D.cy) < 9 && a.x > -40 && a.x < -12);
      D.o += ((near && !busy ? 1 : 0) - D.o) * Math.min(1, 5 * glDt);
      const w = 6 * (1 - D.o) + .2, col = [.78, .81, .85];
      boxes.push({ x: -12.2, y: D.cy - 6, z: FL, w: .9, d: w, h: 6.8, c: col }, { x: -12.2, y: D.cy + 6 - w, z: FL, w: .9, d: w, h: 6.8, c: col });
    }
    glr.render([W, Hh], { k: S0 * cam.z, ox: cam.ox - cam.x * cam.z, oy: cam.oy - cam.y * cam.z }, list, shadows, boxes);
  };

  /* ---------- Pouls ----------
     Toutes les heures d'horloge, Pouls rejoue les douze heures qui viennent à partir de l'état du service,
     avec l'équipe prévue puis avec chaque renfort ou retrait possible, et propose le meilleur. Une fois
     appliqué, il compare ce qu'il avait prévu sans le changement à l'attente vraiment mesurée. */
  let adv = null, nextAdv = 0, thinking = null;
  const hh = (h) => { h = ((h % 24) + 24) % 24; return h ? `${h} h` : "minuit"; };
  const hm = (m) => { m = ((Math.round(m) % 1440) + 1440) % 1440; return `${String(Math.floor(m / 60)).padStart(2, "0")}:${String(m % 60).padStart(2, "0")}`; };
  const fmt = (m) => { m = Math.max(0, Math.round(m)); return m < 60 ? `${m} min` : `${Math.floor(m / 60)} h ${String(m % 60).padStart(2, "0")}`; };
  const euros = (v) => `${Math.abs(Math.round(v)).toLocaleString("fr-FR")} €`;
  const who_ = (p) => { const i = p.info; return i.age < 16 ? `Un enfant de ${i.age} ans` : `${i.f ? "Mme" : "M."} ${i.ini}., ${i.age} ans,`; };
  // Ce que le jeu sait du service, dans les termes du moteur.
  const snapshot = () => {
    const init = { tri: [], wait: [], placed: [], uhcd: [], uhcdOut: [], docs: [], ides: [], iaos: [], brs: [], aval };
    const rem = (v) => Math.max(1, v - clock);
    for (const a of ags) {
      if (a.role === "br" && a.st === "job") init.brs.push(rem(a.jobEnd || clock + 10));
      if ((a.role === "doc" || a.role === "ide") && (a.st === "go" || a.st === "exam" || a.st === "care")) init[a.role + "s"].push(rem(a.jobEnd || clock + 8));
      if (a.role === "iao" && a.busy) init.iaos.push(3);
      if (!a.pt || a.st === "out" || a.st === "psa" || a.dead) continue;
      const p = { t: a.c0, ...a.info };
      if (["q", "toTri", "tri"].includes(a.st)) { init.tri.push(p); continue; }
      if (!a.place) { if (["toSeat", "wait", "amb"].includes(a.st) || (a.st === "ride" && !a.need)) init.wait.push(p); continue; }
      if (a.place.kind === "uhcd") { if (a.brOn) init.uhcdOut.push(10); else init.uhcd.push(p); continue; }
      const s = { ...p, area: a.place.kind, examined: !!a.examined, ideDone: !!a.ideDone, img: a.img.slice(), synDone: !!a.synDone };
      if (!a.examined && !a.docOn && (a.st === "toBox" || a.st === "climb")) s.walkIn = rem(a.eta || clock + 5);
      else if (a.done) { if (a.st === "aval") s.waitAval = true; else s.gone = a.need === "uhcd" ? 15 : 8; if (a.uhcdTo) init.uhcd.push(p); }
      else {
        if (a.docOn) { if (a.examined) s.synIn = rem(a.docEnd); else s.examIn = rem(a.docEnd); }
        if (a.ideOn) s.ideIn = rem(a.ideEnd);
        if (a.labAt != null) s.labIn = a.labAt - clock;
        if (a.imgOn) s.imgIn = rem(a.imgEnd || clock + 15);
        if (a.docOn && !a.examined) { const im = []; if (a.info.radio) im.push(a.grav <= 2 && a.place.kind !== "sauv" ? "radioW" : "radio"); if (a.info.scan) im.push("scan"); s.img = im; }
      }
      init.placed.push(s);
    }
    // Les ambulances qui attendent dans la rue qu'une aire se libère : leurs patients attendent déjà.
    for (const A of ambs) if (!A.crew && A.q) init.wait.push({ t: A.q.t, ...A.q.info });
    if (scanBusy) init.scan = 15;
    if (radioBusy) init.radio = 10;
    return init;
  };
  const think = () => {
    thinking = prepare({ now: clock, sched, init: snapshot(), events: known() });
    card();
  };
  const thinkStep = () => {
    if (!thinking) return;
    if (!thinking.step(10)) return;
    const r = thinking.result(); thinking = null;
    adv = r.best ? { ...r.best, st: "show", a: r.best.start * 60, b: (r.best.start + r.best.len) * 60, at: clock } : { st: "ok", base: r.base, psa: r.psa, until: clock + 90 };
    card(); team();
  };
  const pouls = () => {
    if (!adv && !thinking && clock >= nextAdv) think();
    else if (adv && adv.st === "show" && clock > Math.max(adv.at + 120, adv.a + 30)) { adv = null; team(); }
    else if (adv && adv.st === "ok" && clock > adv.until) { adv = null; nextAdv = clock; }
    else if (adv && adv.st === "applied" && clock > adv.b + 60) { adv.st = "done"; adv.until = clock + 120; card(); }
    else if (adv && adv.st === "done" && clock > adv.until) { adv = null; nextAdv = clock; team(); }
  };
  const measured = () => {
    let s = 0, c = 0;
    for (const e of log) if (e.c0 >= adv.a && e.c0 < adv.b + 60) { s += e.psa ? P.PSA : e.w; c++; }
    for (const p of ags) if (p.pt && !p.seen && p.st !== "psa" && p.c0 >= adv.a && p.c0 < adv.b + 60) { s += clock - p.c0; c++; }
    return c >= 3 ? s / c : null;
  };

  /* ---------- Les commandes ---------- */
  const $ = (s) => app.querySelector(s);
  const clockEl = $(".clock"), kpiEl = $(".kpi"), qEl = $(".q"), psaEl = $(".psa"), avalEl = $(".aval"), costEl = $(".cost b");
  const pc = $(".pouls"), pst = pc.querySelector(".pst"), pmsg = pc.querySelector(".pmsg"), pwhat = pc.querySelector(".pwhat"), pnum = pc.querySelector(".pnum"), pgo = pc.querySelector(".go"), pno = pc.querySelector(".no");
  const roles = Object.fromEntries(ROLES.map((r) => {
    const box = app.querySelector(`.role[data-r="${r}"]`), day_ = box.querySelector(".day");
    for (let h = 0; h < 24; h++) day_.appendChild(document.createElement("i"));
    return [r, { box, n: box.querySelector("b"), cells: [...day_.children] }];
  }));
  const shown = {};
  const put = (key, e, v) => { if (e && shown[key] !== v) { shown[key] = v; e.textContent = v; } };
  const team = () => {
    const h = hourOf(clock), win = adv && (adv.st === "show" || adv.st === "applied") ? adv : null;
    let cost = 0;
    for (const r of ROLES) {
      const R_ = roles[r], u = r === "uhcd";
      put("n" + r, R_.n, String(u ? sched.uhcd[h] * P.UHCD : sched[r][h]));
      R_.box.classList.toggle("off", u && !sched.uhcd[h]);
      R_.cells.forEach((c, i) => {
        const n = sched[r][i], inWin = win && win.role === r && [...Array(win.len)].some((_, j) => (win.start + j) % 24 === i);
        c.style.setProperty("--n", (n + (inWin && win.st === "show" ? win.d : 0)) * (u ? 3 : 1));
        c.className = (i === h ? "now " : "") + (inWin ? (win.st === "show" ? "pv" : "ap") : "");
      });
      R_.box.classList.toggle("hint", !!(win && win.st === "show" && win.role === r));
      cost += sched[r].reduce((s, n) => s + n, 0) * P.COST[r];
    }
    put("cost", costEl, euros(cost));
  };
  const what = (a) => (a.role === "uhcd" ? `${a.d > 0 ? "Ouvrir" : "Fermer"} l'UHCD de ${hh(a.start)} à ${hh(a.start + a.len)}` : `${a.d > 0 ? "+" : "−"} 1 ${NAME[a.role][0]} de ${hh(a.start)} à ${hh(a.start + a.len)}`);
  const why = { doc: "les médecins : trop de patients attendent un premier examen", ide: "les infirmières de box : bilans et ECG prennent du retard", iao: "l'accueil : la file s'allonge avant le tri", br: "les brancardiers : examens et montées à l'étage attendent", uhcd: "les box, occupés par des patients qui attendent un lit d'étage" };
  const card = () => {
    let s = "", m = "", w = "", num = "", act = false;
    if (thinking && !adv) { s = "Analyse"; m = "Pouls rejoue les 12 prochaines heures…"; }
    else if (!adv) { s = ""; m = "Pouls surveille le service."; }
    else if (adv.st === "ok") { s = "Rien à changer"; m = `L'équipe prévue tient. Attente prévue : ${fmt(adv.base)}.`; }
    else {
      w = what(adv);
      if (adv.st === "show") {
        s = adv.d > 0 ? "Blocage prévu" : "Économie possible";
        const ps = adv.psaB - adv.psaC >= .5 ? ` et ${Math.round(adv.psaB)} départs sans soins` : "";
        m = adv.d > 0 ? `Goulot : ${why[adv.role]}. Sans changement, ${fmt(adv.baseW)} d'attente de ${hh(adv.start)} à ${hh(adv.start + adv.len)}${ps}.` : adv.role === "uhcd" ? `L'UHCD restera vide de ${hh(adv.start)} à ${hh(adv.start + adv.len)}.` : `Les ${NAME[adv.role][1]} auront peu à faire de ${hh(adv.start)} à ${hh(adv.start + adv.len)}.`;
        num = adv.d > 0 ? `−${Math.round(adv.gain)} min · +${euros(adv.cost)}` : `${adv.gain < -.5 ? "+" + Math.round(-adv.gain) + " min · " : ""}−${euros(-adv.cost)}`;
        act = true;
      } else {
        const got = measured();
        s = adv.st === "done" ? "Résultat" : "Appliqué";
        m = `Prévu : ${fmt(adv.baseW)} sans, ${fmt(adv.candW)} avec.`;
        num = got == null ? "Mesure en cours" : `${adv.st === "done" ? "Mesuré" : "Mesuré pour l'instant"} : ${fmt(got)}`;
      }
    }
    put("pst", pst, s); put("pmsg", pmsg, m); put("pwhat", pwhat, w); put("pnum", pnum, num);
    pc.classList.toggle("act", act);
    pc.classList.toggle("on", !!adv && adv.st !== "ok");
  };

  // Les annonces : un événement, un départ sans soins. Une à la fois, quelques secondes.
  const toastEl = $(".toast"), toasts = [];
  let toastT = 0;
  const toast = (msg, kind) => { if (!toastEl) return; toasts.push({ msg, kind }); if (toasts.length > 3) toasts.splice(1, 1); };
  const toastTick = (dt) => {
    if (!toastEl) return;
    toastT -= dt;
    if (toastT > 0) return;
    if (!toasts.length) { toastEl.classList.remove("on"); return; }
    const { msg, kind } = toasts.shift();
    toastEl.textContent = msg; toastEl.className = "hud toast on " + (kind || "");
    toastT = kind === "ev" ? 7 : 4.5;
  };

  // Le bilan de 8 h : la journée passée, en quelques chiffres.
  const repEl = $(".rep");
  const report = () => {
    const d = ds; ds = newDay();
    if (!repEl || !d.arr) return;
    const rows = [
      ["Patients arrivés", String(d.arr)],
      ["Attente moyenne avant médecin", d.seen ? fmt(d.w / d.seen) : "—"],
      ["Partis sans soins", String(d.psa)],
      ["Hospitalisés", `${d.hosp}${d.uhcd ? ` (dont ${d.uhcd} passés par l'UHCD)` : ""}`],
      ["Heure la plus dure", `${hh(d.worstH)} · ${fmt(d.worst)}`],
      ["Coût de l'équipe", euros(d.cost)],
    ];
    repEl.querySelector(".rh").textContent = `Bilan, de ${hm(d.from)} à 08:00`;
    repEl.querySelector(".rb").replaceChildren(...rows.map(([a, b]) => { const r = document.createElement("p"); const x = document.createElement("span"); x.textContent = a; const y = document.createElement("b"); y.textContent = b; r.append(x, y); return r; }));
    repEl.classList.add("on"); repEl.__t = t + 14;
  };
  if (repEl) repEl.querySelector("button").addEventListener("click", () => repEl.classList.remove("on"));

  // La fiche du patient : on le touche (ou on le survole), on voit qui il est et où il en est.
  const pcEl = $(".pcard");
  const stepOf = (p) => {
    const i = p.info, pl = p.place, wt = fmt(clock - p.c0);
    switch (p.st) {
      case "q": case "toTri": return "À l'accueil, attend le tri";
      case "tri": return "Tri par l'infirmière d'accueil";
      case "toSeat": case "wait": return `Attend ${areaOf(i) === "cc" ? "une consultation" : areaOf(i) === "sauv" ? "le déchocage" : "un box"} depuis ${wt}`;
      case "amb": case "ride": if (!pl) return `Sur un brancard, attend ${areaOf(i) === "sauv" ? "le déchocage" : "un box"} depuis ${wt}`; break;
      case "psa": return "Repart sans avoir vu de médecin";
      case "out": case "getup": return "Rentre à domicile";
      case "toBox": case "climb": if (!p.examined) return `S'installe : ${pl ? pl.name : ""}`; break;
      case "toImg": case "fromImg": return "Va à la radio, à pied";
      case "img": return p.kind_ === "scan" ? "Au scanner" : "À la radio";
      case "aval": return `Attend un lit d'étage depuis ${fmt(clock - p.avalT)}, son box reste pris`;
      case "uhcdW": return p.need ? "Monte à l'étage" : `À l'UHCD, attend un lit d'étage depuis ${fmt(clock - p.avalT)}`;
    }
    if (p.brOn) return p.need === "scan" ? "Part au scanner" : p.need === "radio" ? "Part à la radio" : p.need === "uhcd" ? "Descend à l'UHCD" : "Monte à l'étage";
    if (p.need === "hosp" || p.need === "rea" || p.need === "hospU" || p.need === "uhcd") return `Hospitalisation : attend un brancardier`;
    if (p.need) return `Attend un brancardier pour ${p.need === "scan" ? "le scanner" : "la radio"}`;
    if (p.docOn) return p.examined ? "Le médecin revient avec les résultats" : "Examiné par le médecin";
    if (!p.examined) return `Attend le médecin depuis ${wt}`;
    if (p.ideOn) return "Soins : constantes, prise de sang" + (i.ecg ? ", ECG" : "");
    if (!p.ideDone) return "Attend l'infirmière";
    if (i.bio && !(p.labAt <= clock)) return `Bilan sanguin : résultats dans ${fmt(p.labAt - clock)}`;
    if (p.synQ) return "Résultats prêts, attend le médecin";
    return pl ? pl.name : "";
  };
  const GRAV = ["", "Vert", "Jaune", "Orange", "Rouge"];
  const pcard = () => {
    if (!pcEl) return;
    const p = sel || hov;
    if (!p || p.dead) { if (shown.pc !== "") { shown.pc = ""; pcEl.classList.remove("on"); } return; }
    const i = p.info;
    const exams = [["Bilan", i.bio, p.labAt != null && p.labAt <= clock], ["ECG", i.ecg, p.ideDone], ["Radio", i.radio, p.examined && !p.img.includes("radio") && !p.img.includes("radioW")], ["Scanner", i.scan, p.examined && !p.img.includes("scan")]].filter((e) => e[1] && p.grav);
    const html = `<b>${who_(p).replace(/,$/, "")}</b><span class="g g${p.grav}">${p.grav ? GRAV[p.grav] : "Non trié"}</span><p class="mo">${p.grav ? MOTIFS[i.motif][0] : "Motif à préciser au tri"}${i.amb ? " · SAMU" : ""}</p><p class="sp">${stepOf(p)}</p>${exams.length ? `<p class="ex">${exams.map(([n, , d]) => `<i class="${d ? "ok" : ""}">${n}</i>`).join("")}</p>` : ""}<p class="ar">Arrivé${i.f ? "e" : ""} à ${hm(p.c0)}${p.seen ? "" : ` · ${fmt(clock - p.c0)}`}</p>`;
    if (shown.pc !== html) { shown.pc = html; pcEl.innerHTML = html; pcEl.classList.add("on"); }
  };
  const hud = (force) => {
    const cm = Math.floor(clock) % 1440;
    put("clock", clockEl, `${String(Math.floor(cm / 60)).padStart(2, "0")}:${String(cm % 60).padStart(2, "0")}`);
    put("kpi", kpiEl, fmt(waitAvg));
    put("q", qEl, String(ags.reduce((n, p) => n + (p.pt && !p.seen && p.st !== "psa" ? 1 : 0), 0)));
    put("psa", psaEl, String(ds.psa));
    if (psaEl) psaEl.classList.toggle("bad", ds.psa > 0);
    put("aval", avalEl, avalQ.length ? `${avalQ.length} en attente` : `${aval} libre${aval > 1 ? "s" : ""}`);
    if (avalEl) avalEl.classList.toggle("bad", avalQ.length > 0);
    for (const p of ags) if (p.pt) {
      const long = !p.seen && p.st !== "psa" && clock - p.c0 > (p.grav ? P.TARGET[p.grav] : 30);
      if (p.long !== long) p.g.classList.toggle("long", (p.long = long));
    }
    const h = hourOf(clock);
    if (force || shown.h !== h) { shown.h = h; team(); }
    if (adv && adv.st !== "show") card();
    if (repEl && repEl.classList.contains("on") && t > repEl.__t) repEl.classList.remove("on");
    pcard();
  };

  pgo.addEventListener("click", () => {
    if (!adv || adv.st !== "show") return;
    for (let j = 0; j < adv.len; j++) { const h = (adv.start + j) % 24; sched[adv.role][h] = Math.max(P.MIN_STAFF[adv.role], Math.min(P.MAX_STAFF[adv.role], sched[adv.role][h] + adv.d)); }
    adv.st = "applied"; card(); team();
  });
  pno.addEventListener("click", () => { adv = null; nextAdv = clock + 120; card(); team(); });
  for (const r of ROLES) for (const b of roles[r].box.querySelectorAll("button")) b.addEventListener("click", () => {
    const d = b.classList.contains("p") ? 1 : -1;
    sched[r] = sched[r].map((n) => Math.max(P.MIN_STAFF[r], Math.min(P.MAX_STAFF[r], n + d)));
    if (r === "uhcd") serveAval();
    if (adv && (adv.st === "show" || adv.st === "ok")) { adv = null; nextAdv = clock + 10; }
    thinking = null; card(); team();
  });
  for (const b of app.querySelectorAll(".spd button")) b.addEventListener("click", () => {
    speed = +b.dataset.s;
    for (const o of app.querySelectorAll(".spd button")) o.classList.toggle("on", o === b);
    app.classList.toggle("paused", !speed);
  });
  for (const b of app.querySelectorAll(".zm button")) b.addEventListener("click", () => zoomAt(cam.ox, cam.oy, cam.z * (b.dataset.z === "+" ? 1.3 : 1 / 1.3)));

  /* ---------- Toucher le plan ----------
     Un doigt (ou la souris) fait glisser le plan ; deux doigts, ou Ctrl + molette, zooment ; un toucher bref
     sur un patient ouvre sa fiche. */
  const pts = new Map();
  let drag = null;
  const rel = (e) => { const r = plan.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; };
  const nearest = (sx, sy, rmax) => {
    let best = null, bd = rmax;
    for (const a of ags) {
      if (!a.pt || a.dead) continue;
      const host = a.hidden ? ags.find((G) => G.rider === a) : a;
      if (!host) continue;
      const [x, y] = toScreen(host.x, host.y, (host.z || 0) + (a.hidden ? GZ : 0) + 4);
      const d = Math.hypot(x - sx, y - sy);
      if (d < bd) { bd = d; best = a; }
    }
    return best;
  };
  plan.addEventListener("pointerdown", (e) => {
    plan.setPointerCapture(e.pointerId);
    pts.set(e.pointerId, rel(e));
    const ps = [...pts.values()];
    drag = { moved: 0, cx: cam.x, cy: cam.y, z: cam.z, p0: ps.map((q) => [...q]) };
    if (ps.length === 2) { drag.d0 = Math.hypot(ps[0][0] - ps[1][0], ps[0][1] - ps[1][1]); drag.m0 = [(ps[0][0] + ps[1][0]) / 2, (ps[0][1] + ps[1][1]) / 2]; drag.moved = 99; }
    plan.classList.add("drag");
  });
  plan.addEventListener("pointermove", (e) => {
    if (!pts.has(e.pointerId)) {
      if (e.pointerType === "mouse" && !sel) { const [sx, sy] = rel(e); const h = nearest(sx, sy, 16); if (h !== hov) { hov = h; pcard(); } plan.classList.toggle("pick", !!h); }
      return;
    }
    pts.set(e.pointerId, rel(e));
    const ps = [...pts.values()];
    if (ps.length === 1 && drag.p0.length === 1) {
      const dx = ps[0][0] - drag.p0[0][0], dy = ps[0][1] - drag.p0[0][1];
      drag.moved = Math.max(drag.moved, Math.hypot(dx, dy));
      if (drag.moved > 5) { cam.x = drag.cx - dx / cam.z; cam.y = drag.cy - dy / cam.z; cam.user = true; applyCam(); }
    } else if (ps.length === 2 && drag.d0) {
      const d = Math.hypot(ps[0][0] - ps[1][0], ps[0][1] - ps[1][1]), m = [(ps[0][0] + ps[1][0]) / 2, (ps[0][1] + ps[1][1]) / 2];
      const [zMin, zMax] = zLim(), nz = Math.max(zMin, Math.min(zMax, drag.z * d / drag.d0));
      // Le point du monde sous le milieu des doigts au départ reste sous leur milieu.
      const wx = drag.cx + (drag.m0[0] - cam.ox) / drag.z, wy = drag.cy + (drag.m0[1] - cam.oy) / drag.z;
      cam.z = nz; cam.x = wx - (m[0] - cam.ox) / nz; cam.y = wy - (m[1] - cam.oy) / nz; cam.user = true; applyCam();
    }
  });
  const up = (e) => {
    if (!pts.has(e.pointerId)) return;
    pts.delete(e.pointerId);
    if (!pts.size) {
      plan.classList.remove("drag");
      if (drag && drag.moved <= 5 && e.type === "pointerup") {
        const [sx, sy] = rel(e), p = nearest(sx, sy, e.pointerType === "mouse" ? 16 : 26);
        sel = p && p !== sel ? p : null; hov = null; pcard();
      }
      drag = null;
    } else { const ps = [...pts.values()]; drag = { moved: 99, cx: cam.x, cy: cam.y, z: cam.z, p0: ps.map((q) => [...q]) }; }
  };
  plan.addEventListener("pointerup", up);
  plan.addEventListener("pointercancel", up);
  plan.addEventListener("pointerleave", (e) => { if (e.pointerType === "mouse" && hov) { hov = null; pcard(); } });
  plan.addEventListener("wheel", (e) => {
    if (!e.ctrlKey && !e.metaKey) return; // la molette seule fait défiler la page
    e.preventDefault();
    const [sx, sy] = rel(e);
    zoomAt(sx, sy, cam.z * Math.exp(-e.deltaY * .0025));
  }, { passive: false });

  // La scène démarre déjà vivante : quelques secondes simulées d'avance.
  fit();
  build();
  resize();
  draw(); hud(true); card();
  new ResizeObserver(() => resize()).observe(plan);
  let last = performance.now(), hudT = 0;
  const frame = (now) => {
    requestAnimationFrame(frame);
    const dt = Math.max(0, Math.min(.05, (now - last) / 1000)); last = now;
    for (let i = 0; i < speed; i++) tick(dt);
    thinkStep();
    draw();
    if (glr) glDraw();
    toastTick(dt);
    if ((hudT += dt) > .12) { hudT = 0; hud(); }
  };
  requestAnimationFrame(frame);
  window.__sim = {
    get t() { return t; }, get clock() { return clock; }, get ags() { return ags; }, get places() { return places; }, get adv() { return adv; },
    get sched() { return sched; }, get waitAvg() { return waitAvg; }, get log() { return log; }, get ambs() { return ambs; }, get aval() { return aval; }, get avalQ() { return avalQ; },
    pos: (a) => toScreen(a.x, a.y, (a.z || 0) + 4), get L() { return L; }, get evs() { return evs; }, get scanBusy() { return scanBusy; }, get radioBusy() { return radioBusy; }, get ds() { return ds; }, cam, meter, tick, draw, hud, snapshot, report, toast,
    look: (x, y, z) => { const [px, py] = k.iso(x, y); cam.x = px; cam.y = py; cam.z = z; cam.user = true; applyCam(); },
  };
  addEventListener("resize", () => fit());
  document.fonts.ready.then(() => fit());
}
