// L'accueil : le menu du mobile, le titre ajusté, puis le jeu des urgences du hero.
import { createIso } from "/assets/iso.js";
import { P, SCHED, ROLES, hourOf, advise, draw as trace } from "/assets/pouls.js";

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
  // l'infirmière d'accueil les trie et leur donne une couleur de gravité ; ils attendent assis qu'un box
  // se libère ; un médecin vient les examiner ; un brancardier les emmène au scanner ou à l'étage ; ils
  // repartent. Chaque étape attend une personne ou un lit. Le joueur règle l'équipe, heure par heure,
  // et Pouls, qui rejoue les heures à venir, dit où ça va coincer et quoi changer.
  // Le cadre est une fenêtre sur un étage plus grand que lui : sur un cadre large le service s'étale de
  // gauche à droite ; sur un cadre haut (mobile), de haut en bas. Six box dans les deux cas.
  const NS = "http://www.w3.org/2000/svg";
  const app = document.querySelector(".app"), svg = app.querySelector(".plan svg"), plan = app.querySelector(".plan");
  const el = (tag, attrs = {}, parent) => { const e = document.createElementNS(NS, tag); for (const k in attrs) e.setAttribute(k, attrs[k]); if (parent) parent.appendChild(e); return e; };
  const warm = Math.max(0, Math.min(120, +(new URLSearchParams(location.search).get("t") || 5) || 0));

  const COS = Math.cos(Math.PI / 6);
  const H = 6, T = 1.6, TF = 2.6;      // murs : hauteur, épaisseur des cloisons et des façades
  const R = 2.2, SEAT_H = 2.4, BED_H = 3.2, GZ = 3.3, TABLE_H = 3.6; // un pion ; hauteurs d'assise, de lit, de brancard, de table
  const r2 = (v) => Math.round(v * 100) / 100;

  // Le monde dessiné, refait à chaque changement de cadre.
  let k, sc, W = 0, Hh = 0, L, st = [], solids, figure, tpl = {}, ambG;
  let ags = [], seats = [], stands = [], boxes = [], deskQ = [], amb = null, scanBusy = null;
  let nextArrival = 0, nextAmb = 0, nextCall = 0;
  // Le jeu, qui survit aux changements de cadre.
  let t = 0, clock = 16 * 60, sched = SCHED(), speed = 1, seq = 0, waits = [], log = [], first = true, waitAvg = 30;

  const build = () => {
    const rc = plan.getBoundingClientRect(), bw = Math.round(rc.width), bh = Math.round(rc.height);
    if (bw < 60 || bh < 60) return;
    W = bw; Hh = bh;
    plan.classList.add("still"); // rien ne s'anime pendant qu'on reconstruit : la scène apparaît dans son état
    // La caméra : l'échelle qui fait tenir la zone d'action (U de part et d'autre, V en haut et en bas), bornée.
    const tall = W / Hh < 1.25;
    // Même plan qu'avant (le cadre a seulement changé de taille) : on redessine, mais la partie continue, chacun à sa place.
    const keep = !!L && L.tall === tall, old = keep ? { L, seats, stands, boxes } : null;
    const cam = tall ? { U: 104, V: 190, u: 4, v: -8 } : { U: 210, V: 146, u: -10, v: 6 };
    sc = Math.max(1.6, Math.min(3.8, W / (2 * COS * cam.U), Hh / cam.V));
    let oy = Hh / 2 - cam.v * sc / 2;
    if (tall) {
      // Sur mobile, les panneaux couvrent le haut et le bas : le service (de la porte d'entrée aux box du sud)
      // tient dans la bande libre entre l'horloge et la carte de Pouls posée sur l'équipe.
      const pr = plan.getBoundingClientRect(), top = app.querySelector(".hud.tl").getBoundingClientRect().bottom - pr.top + 8;
      const bot = app.querySelector(".team").getBoundingClientRect().top - pr.top - 118, A0 = -150, A1 = 66;
      if (bot - top > 80) { sc = Math.max(1.6, Math.min(sc, 2 * (bot - top) / (A1 - A0))); oy = (top + bot) / 2 - (A0 + A1) / 4 * sc; }
    }
    k = createIso({ scale: sc, origin: [W / 2 - cam.u * COS * sc, oy] });

    svg.replaceChildren();
    svg.setAttribute("viewBox", `0 0 ${W} ${Hh}`);
    const ground = el("g", { class: "ground" }, svg);

    /* ---------- Les outils de dessin ---------- */
    const P_ = (cls, d, parent) => el("path", { class: cls, d }, parent);
    const solid = (g, f) => { P_("left", f.left, g); P_("right", f.right, g); P_("edges", f.edges, g); P_("top", f.top, g); return g; };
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
    const floor = (cls, x, y, w, d) => P_("fl " + cls, k.quad(x, y, w, d, 0), ground);
    const mark = (cls, d) => P_(cls, d, ground);

    // Une personne : un pion, dessiné une fois à l'origine du monde puis déplacé. La tête porte la couleur
    // de gravité ; au-dessus, la bulle « ! » de l'attente trop longue ; autour, l'anneau d'un soin en cours.
    figure = el("g");
    cyl(figure, 0, 0, R, 5.2);
    {
      const [hx, hy] = k.iso(0, 0, 7.3), hr = r2(2 * sc);
      el("circle", { class: "top head", cx: r2(hx), cy: r2(hy), r: hr }, figure);
      el("circle", { class: "pr", cx: r2(hx), cy: r2(hy), r: r2(hr + 3), pathLength: 1, transform: `rotate(-90 ${r2(hx)} ${r2(hy)})` }, figure);
      const bub = el("g", { class: "bub" }, figure), hb = 13;
      el("rect", { x: r2(hx - 6), y: r2(hy - hr - 4 - hb), width: 12, height: hb }, bub);
      const tx = el("text", { x: r2(hx), y: r2(hy - hr - 7.5) }, bub); tx.textContent = "!";
    }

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
        P_("etch", d, g);
      });
      S("seat", x, c - 3.9, w, 1.1, 5.4, 0, .4);
      return Array.from({ length: n }, (_, i) => [r2(x + 3.3 + i * 6.2), c]);
    };
    const screen = (x, y, z, ax = true) => (ax ? S("scr", x - 1.9, y - .3, 3.8, .6, 2.7, z + .5, .2) : S("scr", x - .3, y - 1.9, .6, 3.8, 2.7, z + .5, .2));
    const stool = (x, y, cls = "eq") => C(cls, x, y, 1.5, 2.4);
    const plant = (x, y) => G("plant", bx(x - 2.6, y - 2.6, 5.2, 5.2, 8), (g) => { cyl(el("g", { class: "pot" }, g), x, y, 1.7, 2.6); cyl(g, x, y, 2.7, 2.6, 2.6); cyl(g, x, y, 1.8, 2.2, 5.2); });
    const cabinet = (x, y, w, d, cls = "eq", sink = true, h = 4.4) => G(cls, bx(x, y, w, d, h), (g) => {
      sl(g, x, y, w, d, h, 0, .3);
      P_("etch", w >= d
        ? s3([x + .7, y + d, h / 2], [x + w - .7, y + d, h / 2]) + s3([x + w / 2, y + d, .5], [x + w / 2, y + d, h - .5])
        : s3([x + w, y + .7, h / 2], [x + w, y + d - .7, h / 2]) + s3([x + w, y + d / 2, .5], [x + w, y + d / 2, h - .5]), g);
      if (sink) P_("etch", w >= d ? k.outline(x + 1, y + .9, w / 2 - 1.4, d - 1.8, .8, h) : k.outline(x + .9, y + 1, w - 1.8, d / 2 - 1.4, .8, h), g);
    });
    const shelf = (x, y, w, d, h = 5.6) => G("eq", bx(x, y, w, d, h), (g) => {
      sl(g, x, y, w, d, h, 0, .2);
      let e = "";
      for (const z of [h / 3, 2 * h / 3]) e += w >= d ? s3([x + .4, y + d, z], [x + w - .4, y + d, z]) : s3([x + w, y + .4, z], [x + w, y + d - .4, z]);
      const n = Math.round(Math.max(w, d) / 6);
      for (let i = 1; i < n; i++) e += w >= d ? s3([x + i * w / n, y + d, .3], [x + i * w / n, y + d, h - .3]) : s3([x + w, y + i * d / n, .3], [x + w, y + i * d / n, h - .3]);
      P_("etch", e, g);
    });
    const ivPole = (x, y, cls = "eq") => G(cls, bx(x - 1.3, y - 1.3, 2.6, 2.6, 11.4), (g) => {
      P_("edges", k.ring("z", [x, y, 0], 1.3, 14) + s3([x, y, 0], [x, y, 11]) + s3([x - 1.5, y, 11], [x + 1.5, y, 11]), g);
      P_("bag", fY(x + .5, x + 2.3, y, 7.6, 10.5), g);
      P_("edges", s3([x + 1.4, y, 7.6], [x + 1.4, y, 5.2]), g);
    });
    const monitor = (x, y, cls = "eq") => G(cls, bx(x - 2.5, y - 1.2, 5, 2.4, 9.4), (g) => {
      P_("edges", k.ring("z", [x, y, 0], 1.2, 14) + s3([x, y, 0], [x, y, 5.6]), g);
      sl(el("g", { class: "scr" }, g), x - 2.5, y - .4, 5, .8, 3.6, 5.6, .2);
      P_("ecg", k.pathOf([[-1.9, 7.2], [-1, 7.2], [-.6, 8.4], [-.1, 6.3], [.4, 7.7], [.8, 7.2], [1.9, 7.2]].map(([dx, z]) => k.iso(x + dx, y + .4, z)), false), g);
    });
    // Un lit, tête au fond (vers -y) : cadre, matelas, oreiller. Le patient s'y assoit, dossier relevé.
    const bedUnit = (x, y, cls = "") => {
      const g = el("g", { class: "bed" + cls });
      sl(g, x, y - 1, 9, 1, 5.4, 0, .3);
      sl(g, x, y, 9, 19, BED_H, 0, 1);
      P_("etch", k.outline(x + .9, y + .9, 7.2, 17.2, .8, BED_H) + s3([x + .9, y + 8.2, BED_H], [x + 8.1, y + 8.2, BED_H]), g);
      sl(g, x + 1.7, y + 1.5, 5.6, 3.6, .7, BED_H, 1);
      items.push({ el: g, box: bx(x, y - 1, 9, 20, 5.4) });
      g.c = [x + 4.5, y + 10.5]; // là où le patient s'installe
      return g;
    };
    // Le scanner : l'anneau, et sa table qui sort vers l'ouest.
    const scanner = (x, y) => {
      G("eq", bx(x, y, 6, 22, 13), (g) => { sl(g, x, y, 6, 22, 13, 0, 1.6); P_("etch", k.ring("x", [x + 6, y + 11, 6.8], 5.2), g); P_("bore", k.ring("x", [x + 6, y + 11, 6.8], 3.9), g); });
      S("eq", x - 24, y + 8, 24, 6, TABLE_H, 0, 1);
      mark("etch", k.ring("z", [x - 6, y + 11, 0], 21, 48));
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
    // Deux cages d'ascenseur ; leurs portes sur la face qu'on voit (sud ou est), ou sur celle qu'on ne voit pas (nord).
    const lift = (x, y, w, d, side) => {
      floor("core", x, y, w, d);
      const along = side !== "east";
      for (const i of [0, 1]) {
        const [cx, cy, cw, cd] = along ? [x + 4 + i * (w / 2 - 1), y + 5, w / 2 - 7, d - 12] : [x + 5, y + 4 + i * (d / 2 - 1), w - 12, d / 2 - 7];
        mark("etch", k.quad(cx, cy, cw, cd, 0) + s3([cx, cy, 0], [cx + cw, cy + cd, 0]) + s3([cx + cw, cy, 0], [cx, cy + cd, 0]));
        if (side === "north") continue;
        const south = side === "south";
        const [a, b] = south ? [cx + cw / 2 - 6, cx + cw / 2 + 6] : [cy + cd / 2 - 6, cy + cd / 2 + 6], f = (south ? y + d : x + w) + T / 2;
        G("lift", south ? bx(a, f, 12, .1, 5) : bx(f, a, .1, 12, 5), (g) => {
          P_("door", south ? fY(a, b, f, 0, 4.8) : fX(f, a, b, 0, 4.8), g);
          P_("edges", south ? s3([(a + b) / 2, f, 0], [(a + b) / 2, f, 4.8]) : s3([f, (a + b) / 2, 0], [f, (a + b) / 2, 4.8]), g);
        });
      }
    };
    const ambShape = (g, x, y, ax) => {
      if (ax) {
        sl(g, x, y, 18, 11, 8.4, 1.2, 1); sl(g, x + 18, y, 9, 11, 5.6, 1.2, 1.8);
        P_("band", fY(x + .8, x + 17.4, y + 11, 4.2, 5.6), g);
        P_("wheel", k.ring("y", [x + 5, y + 11, 1.7], 1.7, 16) + k.ring("y", [x + 22, y + 11, 1.7], 1.7, 16), g);
        P_("cross", fY(x + 8, x + 10, y + 11, 6.2, 8.8) + fY(x + 7.3, x + 10.7, y + 11, 7, 8), g);
        sl(el("g", { class: "lamp" }, g), x + 14, y + 3, 2, 5, .9, 9.6, .4);
      } else {
        sl(g, x, y, 11, 18, 8.4, 1.2, 1); sl(g, x, y + 18, 11, 9, 5.6, 1.2, 1.8);
        P_("band", fX(x + 11, y + .8, y + 17.4, 4.2, 5.6), g);
        P_("wheel", k.ring("x", [x + 11, y + 5, 1.7], 1.7, 16) + k.ring("x", [x + 11, y + 22, 1.7], 1.7, 16), g);
        P_("cross", fX(x + 11, y + 8, y + 10, 6.2, 8.8) + fX(x + 11, y + 7.3, y + 10.7, 7, 8), g);
        sl(el("g", { class: "lamp" }, g), x + 3, y + 14, 5, 2, .9, 9.6, .4);
      }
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

    /* ---------- Les lieux du jeu ----------
       Un lieu est un point d'accroche sur le réseau des couloirs (n) et le chemin qui mène de là à
       l'endroit exact (in, qui finit sur l'endroit). Aller d'un lieu à un autre : on rebrousse le chemin
       du premier, on suit les couloirs, on prend celui du second. */
    seats = []; stands = []; boxes = [];
    const nodes = {}, edges = [];
    const node = (id, x, y) => (nodes[id] = [x, y]);
    const chain = (...ids) => { for (let i = 1; i < ids.length; i++) edges.push([ids[i - 1], ids[i]]); };
    const at = (n, ...pts) => ({ n, in: pts });
    const seat = (n, ax, sx, c, fy) => seats.push({ at: [sx, c], sit: true, who: null, loc: at(n, [ax, fy], [sx, fy], [sx, c]) });
    const box = (g, side, loc, doc) => boxes.push({ g, c: g.c, side, loc, doc, who: null });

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
      tiles(X0, Y0, X1, Y1);
      mark("etch", k.outline(X0 + 3, 50, 9, 16, 1, 0) + k.outline(X0 + 3, -7, 7, 14, 1, 0));

      // Façades, puis cloisons quartier par quartier.
      wall(X0, Y0, X0, Y1, [[0, 16], [58, 20]], TF); wall(X0, Y0, X1, Y0, [[0, 14]], TF); wall(X0, Y1, X1, Y1, [[0, 14]], TF); wall(X1, Y0, X1, Y1, [], TF);
      wall(X0, 12, -44, 12); wall(-12, 44, -12, Y1, [[139, 12]]); wall(X0, 104, -12, 104, [[-81, 10], [-35, 10]]); wall(-58, 104, -58, Y1);
      wall(X0, -58, -12, -58); wall(-58, Y0, -58, -12, [[-81, 10], [-127, 10]]); wall(X0, -12, -58, -12, [[-81, 12]]); wall(X0, -104, -12, -104); wall(-12, Y0, -12, -58, [[-127, 12], [-92, 12]]);
      wall(12, -12, X1, -12, [[34, 12], [68, 12], [102, 12], [136, 12], [190, 12]]); wall(12, -58, X1, -58);
      for (const x of [46, 80, 114, 148]) wall(x, -58, x, -12);
      wall(12, Y0, 12, -12, [[-65, 11], [-99, 11]]); wall(12, -92, 58, -92); wall(12, -126, 58, -126); wall(58, Y0, 58, -58); wall(160, Y0, 160, -58, [[-104, 12]]);
      wall(12, 12, X1, 12, [[24, 12], [123, 12], [190, 12]]); wall(12, 12, 12, Y1, [[81, 12], [116, 20]]); wall(12, 58, X1, 58); wall(100, 12, 100, 58); wall(146, 12, 146, 58);
      wall(12, 104, X1, 104, [[81, 12], [127, 12], [173, 12], [216, 12]]); wall(12, 128, X1, 128, [[35, 12], [81, 12], [127, 12], [173, 12], [216, 12]]);
      for (const x of [58, 104, 150, 196]) { wall(x, 58, x, 104); wall(x, 128, x, Y1); }

      // Les couloirs : le grand, d'ouest en est ; le transversal, du nord au sud ; la salle d'attente.
      node("cW", -80, 0); node("cP", -38, 0); node("cH", -22, 0); node("c0", 0, 0);
      for (const x of [34, 68, 102, 136]) node("c" + x, x, 0);
      node("t65", 0, -65); node("cL", 0, -92); node("t99", 0, -99); node("s30", 0, 30); node("s150", 0, 160);
      node("wC", -36, 28); node("wB", -70, 28);
      chain("cW", "cP", "cH", "c0", "c34", "c68", "c102", "c136"); chain("c0", "t65", "cL", "t99"); chain("c0", "s30", "s150"); chain("cH", "wC", "wB");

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

      // Le poste de soins, au carrefour : les médecins attendent devant ; le tri ; les ascenseurs.
      S("eq", -54, -19, 40, 5, 4.2, 0, .4); S("eq", -19, -54, 5, 35, 4.2, 0, .4);
      screen(-45, -16.6, 4.2); screen(-32, -16.6, 4.2); screen(-16.6, -40, 4.2, false);
      stool(-46, -30); shelf(-56, -57, 26, 4); S("eq", -53, -44, 6, 9, 4, 0, .5);
      S("eq", -98, -52, 14, 6, 3.6, 0, .3); screen(-91, -50, 3.6); stool(-91, -42); bedUnit(-72, -55.2, " dim"); slide(true, -12, -75);
      lift(-58, -104, 46, 46, "east");
      decor(X0, -104, 46, 46, 0); decor(X0, Y0, 46, 46, 0); decor(-58, Y0, 46, 46, 2);

      // Les box. Rangée du couloir principal, porte au sud ; le brancard se range le long du lit.
      for (let i = 0; i < 4; i++) {
        const x0 = 12 + 34 * i, g = bedUnit(x0 + 5, -56), n = "c" + (x0 + 22);
        ivPole(x0 + 2.7, -54.4); monitor(x0 + 16.8, -54.6); cabinet(x0 + 21.5, -57, 10, 4.6); stool(x0 + 27, -40);
        mark("rail", poly([[x0 + 19.6, -57], [x0 + 19.6, -32], [x0 + 1, -32]]));
        slide(true, -12, x0 + 4.5);
        box(g, [x0 + 17.5, -45], at(n, [x0 + 22, -28], [x0 + 17.5, -28], [x0 + 17.5, -45]), at(n, [x0 + 22, -28], [x0 + 9.5, -31]));
      }
      // Les box du couloir transversal, porte à l'ouest.
      for (let j = 0; j < 2; j++) {
        const y0 = -92 - 34 * j, yd = y0 + 27, g = bedUnit(30, y0 + 2.8), n = j ? "t99" : "t65";
        ivPole(27.6, y0 + 4.4); monitor(41.8, y0 + 4.2); cabinet(46.5, y0 + 1.8, 10, 4.6); stool(51, y0 + 16);
        mark("rail", poly([[44.6, y0 + 1], [44.6, y0 + 24.5], [26, y0 + 24.5]]));
        slide(false, 12, yd - 17);
        box(g, [42.5, y0 + 14], at(n, [12, yd], [42.5, yd], [42.5, y0 + 14]), at(n, [12, yd], [34.5, y0 + 26]));
      }
      shelf(15, Y0 + 2.2, 38, 4); shelf(53, Y0 + 8, 4, 12);

      // L'imagerie, en face des box : le scanner, sa console.
      scanner(92, 28); S("eq", 40, 13.6, 16, 5, 3.6, 0, .3); screen(45, 15.6, 3.6); screen(52, 15.6, 3.6);
      cabinet(14, 46, 4.6, 10);

      // L'IRM, la réserve et le reste du décor.
      G("eq", bx(84, -120, 6, 22, 13), (g) => { sl(g, 84, -120, 6, 22, 13, 0, 1.6); P_("etch", k.ring("x", [90, -109, 6.8], 5.2), g); P_("bore", k.ring("x", [90, -109, 6.8], 3.9), g); });
      S("eq", 90, -112, 24, 6, 3.6, 0, 1); mark("etch", k.ring("z", [98, -109, 0], 26, 48));
      S("eq", 128, -74, 22, 6, 3.6, 0, .3); screen(134, -72, 3.6); screen(143, -72, 3.6); stool(139, -66);
      decor(160, Y0, 76, 92, 1);
      shelf(151, -57, 80, 4); shelf(160, -42, 30, 4); shelf(160, -30, 30, 4); S("eq", 200, -40, 22, 6, 4, 0, .3);
      decor(100, 12, 46, 46, 1); decor(146, 12, 90, 46, 2);
      [3, 0, 3, 0, 1].forEach((v, i) => decor(12 + 46 * i, 58, i < 4 ? 46 : 40, 46, v));
      [0, 2, 3, 0, 1].forEach((v, i) => decor(12 + 46 * i, 128, i < 4 ? 46 : 40, 46, v));

      return {
        street: { far: [X0 - 96, 58], start: [X0 - 26, 58] },
        // La file de l'accueil, de la banque jusqu'à la porte ; puis les deux postes de tri.
        Q: [[-72, 29], [-70, 35], [-70, 41], [-70, 47], [-70, 53], [-76, 58], [-82, 58], [-88, 58], [-94, 58]],
        desk: [-91, -80].map((x) => ({ by: null, loc: at("wB", [-68, 16], [x, 15.6]), tri: [x, 28], triLoc: at("wB", [-72, 28], [x, 28]) })),
        poste: [-50, -42, -34, -26, -46].map((x, i) => ({ by: null, loc: at("cP", [x, i > 3 ? -6 : -9.5]) })),
        base: [[-5, 42], [5, 42], [-5, 64], [5, 64]].map(([x, y]) => ({ by: null, dir: "+y", loc: at("s30", [x, y]) })),
        lift: at("cL", [-4, -92], [-32, -92]),
        scan: { loc: at("c0", [24, 6], [24, 20], [80, 29]), table: [80, 39] },
        spawn: at("s150", [0, 176], [0, 206]),
        exit: at("cW", [-94, 2], [X0, 2], [X0 - 26, 2], [X0 - 96, 2]),
        // L'ambulance descend la rue, se range sur l'aire, et le brancard entre par la porte du couloir.
        amb: { ax: false, inn: [[X0 - 48, Y0 - 260], [X0 - 48, -34], [X0 - 28, 6], [X0 - 28, 14]], out: [[X0 - 28, 22], [X0 - 48, 64], [X0 - 48, Y1 + 420]],
          rear: [X0 - 22.5, 8], toPark: [[X0 - 22.5, -3], [X0 + 16, -3]], park: at("cW", [X0 + 16, -3]) },
        speed: 52,
      };
    };

    /* ---------- Le plan haut (mobile) : l'accueil en haut, le couloir en travers, les box de part et d'autre ---------- */
    const tallL = () => {
      const X0 = -110, Y0 = -84, X1 = 236, Y1 = 174;
      site(X0, Y0, X1, Y1, [[-62, Y0 - 22, 30], [X0 - 22, 0, 20], [-28, Y0 - 22, 24]]);
      zebra(-70, Y0 - 80, 16, 46, true);
      mark("bay", k.quad(-46, Y0 - 30, 32, 15, 0));
      for (const x of [-76, -48]) C("eq", x, Y0 - 8, .9, 3.2);

      floor("in", X0, Y0, X1 - X0, Y1 - Y0);
      floor("cor", X0, -12, X1 - X0, 24); floor("cor", X0, 104, X1 - X0, 24);
      floor("wai", X0, Y0, 76, 72);
      tiles(X0, Y0, X1, Y1);
      mark("etch", k.outline(-70, Y0 + 3, 16, 9, 1, 0) + k.outline(X0 + 3, -7, 7, 14, 1, 0));

      wall(X0, Y0, X0, Y1, [[0, 16], [116, 14]], TF); wall(X0, Y0, X1, Y0, [[-62, 18]], TF); wall(X0, Y1, X1, Y1, [], TF); wall(X1, Y0, X1, Y1, [], TF);
      wall(X0, -12, -68, -12); wall(-34, Y0, -34, -12);
      // Au nord du couloir : trois box, puis des pièces fermées.
      wall(-34, -12, X1, -12, [[-12, 12], [22, 12], [56, 12], [91, 12], [137, 12], [183, 12], [221, 12]]); wall(-34, -58, 68, -58);
      for (const x of [0, 34]) wall(x, -58, x, -12);
      for (const x of [68, 114, 160, 206]) wall(x, Y0, x, -12);
      // Au sud : le poste de soins, trois box, les ascenseurs, le scanner.
      wall(X0, 12, X1, 12, [[-63, 44.4], [-16, 12], [18, 12], [52, 12], [74, 12], [127, 12], [169, 12], [214, 12]]);
      for (const x of [-86, -40, -6, 28, 62, 108, 146, 192]) wall(x, 12, x, 58);
      wall(X0, 58, X1, 58);
      const xs = [-110, -64, -18, 28, 74, 120, 166, 212, 236], mid = xs.slice(0, -1).map((x, i) => [(x + xs[i + 1]) / 2, 12]);
      wall(X0, 104, X1, 104, mid); wall(X0, 128, X1, 128, mid);
      for (const x of xs.slice(1, -1)) { wall(x, 58, x, 104); wall(x, 128, x, Y1); }

      node("cW", -100, 0); node("cA", -80, 0); node("cP", -68, 0); node("cH", -50, 0);
      for (const x of [-16, -12, 18, 22, 52, 56, 74, 127]) node("c" + x, x, 0);
      node("wA", -62, -62); node("wH", -60, -20);
      chain("cW", "cA", "cP", "cH", "c-16", "c-12", "c18", "c22", "c52", "c56", "c74", "c127"); chain("cH", "wH", "wA");

      // L'accueil.
      S("glass", -71, Y0 - .3, 5.5, .6, H - .8); S("glass", -58.5, Y0 - .3, 5.5, .6, H - .8);
      S("glass", X0 - .3, -8, .6, 4.5, H - .8); S("glass", X0 - .3, 3.5, .6, 4.5, H - .8);
      S("eq", -105, -78, 25, 5, 4.2, 0, .4); screen(-98, -75.6, 4.2); screen(-88, -75.6, 4.2);
      plant(-38.5, -79); plant(-105, -17); plant(-72.5, -17);
      for (const c of [-58, -44, -30]) for (const x0 of [-107, -88]) bench(x0, c).forEach(([sx]) => seat("wA", -62, sx, c, c + 5.4));
      for (const c of [-70, -56, -42]) bench(-54.4, c).forEach(([sx]) => seat("wA", -62, sx, c, c + 5.4));
      for (const y of [-32, -25]) for (const x of [-50, -44, -38]) stands.push({ at: [x, y], who: null, loc: at("wH", [x, y]) });
      shelf(-30, Y0 + 1.6, 40, 4); shelf(16, Y0 + 1.6, 34, 4); S("eq", -28, -72, 8, 6, 4, 0, .3);

      // Les box du nord, porte au sud.
      for (const x0 of [-34, 0, 34]) {
        const g = bedUnit(x0 + 5, -56), n = "c" + (x0 + 22);
        ivPole(x0 + 2.7, -54.4); monitor(x0 + 16.8, -54.6); cabinet(x0 + 21.5, -57, 10, 4.6); stool(x0 + 27, -40);
        mark("rail", poly([[x0 + 19.6, -57], [x0 + 19.6, -32], [x0 + 1, -32]]));
        slide(true, -12, x0 + 4.5);
        box(g, [x0 + 17.5, -45], at(n, [x0 + 22, -28], [x0 + 17.5, -28], [x0 + 17.5, -45]), at(n, [x0 + 22, -28], [x0 + 9.5, -31]));
      }
      // Les box du sud, porte au nord ; le brancard se range le long du lit, côté couloir.
      for (const x0 of [-40, -6, 28]) {
        const g = bedUnit(x0 + 5.2, 15), n = "c" + (x0 + 24);
        ivPole(x0 + 2.7, 16.6); monitor(x0 + 16.6, 16.6); cabinet(x0 + 1.2, 38, 4.6, 10); stool(x0 + 28, 50);
        mark("rail", poly([[x0 + 1, 37], [x0 + 20, 37]]));
        box(g, [x0 + 17.8, 30], at(n, [x0 + 24, 40], [x0 + 17.8, 40], [x0 + 17.8, 30]), at(n, [x0 + 24, 38], [x0 + 9.7, 38]));
      }

      // Le poste de soins, les ascenseurs, le scanner, le décor.
      S("eq", -84, 14, 42, 5, 4.2, 0, .4); screen(-74, 16.4, 4.2); screen(-60, 16.4, 4.2); shelf(-85, 26, 4, 26); stool(-74, 34);
      shelf(X0 + 1.6, 20, 4, 30);
      lift(62, 12, 46, 46, "north");
      scanner(134, 34); S("eq", 132, 14, 12, 5, 3.6, 0, .3); screen(138, 16, 3.6);
      decor(146, 12, 46, 46, 1); decor(192, 12, 44, 46, 2);
      decor(68, Y0, 46, 72, 1); decor(114, Y0, 46, 72, 0); decor(160, Y0, 46, 72, 2); decor(206, Y0, 30, 72, 0);
      const kinds = [0, 3, 1, 2, 3, 0, 1, 0];
      kinds.forEach((v, i) => { decor(xs[i], 58, xs[i + 1] - xs[i], 46, v); decor(xs[i], 128, xs[i + 1] - xs[i], 46, (v + 5) % 4); });

      return {
        street: { far: [-62, Y0 - 96], start: [-62, Y0 - 26] },
        Q: [[-80, -69], [-74, -69], [-68, -69], [-62, -71], [-62, -77], [-62, -83], [-62, -90], [-62, -96], [-62, -102]],
        desk: [-98, -88].map((x) => ({ by: null, loc: at("wA", [-64, -79], [-77, -80.4], [x, -80.4]), tri: [x, -69], triLoc: at("wA", [-68, -66], [x, -69]) })),
        poste: [-80, -72, -64, -56, -88].map((x) => ({ by: null, loc: at("cP", [x, 7.5]) })),
        base: [[-44, -7], [5, -7], [39, -7]].map(([x, y]) => ({ by: null, dir: "+x", loc: at(x < -20 ? "cH" : x < 20 ? "c-12" : "c22", [x - 8, y], [x, y]) })),
        lift: at("c74", [74, 14], [74, 36]),
        scan: { loc: at("c127", [127, 16], [122, 35]), table: [122, 45] },
        spawn: at("cW", [X0, -4], [X0 - 26, -4], [X0 - 96, -4]),
        exit: at("cW", [X0, 3], [X0 - 26, 3], [X0 - 96, 3]),
        amb: { ax: true, inn: [[X0 - 260, Y0 - 66], [-78, Y0 - 66], [-48, Y0 - 28], [-44, Y0 - 28]], out: [[-36, Y0 - 34], [-6, Y0 - 66], [X1 + 420, Y0 - 66]],
          rear: [-48, Y0 - 22.5], toPark: [[-59, Y0 - 22.5], [-59, Y0 + 8], [-59, -20], [-80, -5]], park: at("cA", [-80, -5]) },
        speed: 50,
      };
    };

    L = (tall ? tallL : wideL)();
    L.tall = tall;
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

    /* ---------- Ce qui roule : l'ambulance et les brancards, dessinés une fois à l'origine du monde ---------- */
    ambG = ambShape(el("g", { class: "amb" }), 0, 0, L.amb.ax);
    tpl = {};
    for (const d of ["+x", "-x", "+y", "-y"]) for (const f of [0, 1]) tpl[d + f] = gurney(d, f);

    /* ---------- La partie reprend, déjà vivante ---------- */
    if (keep) {
      // Les lieux et les places restent ceux d'avant ; seuls les dessins sont neufs, à la nouvelle échelle.
      old.boxes.forEach((b, i) => { b.g = boxes[i].g; b.on = undefined; });
      ({ L, seats, stands, boxes } = old);
      for (const a of ags) {
        a.os = a.pf = a.busy_ = undefined;
        if (a.kind === "gur") { a.key = ""; const g = figure.cloneNode(true); g.setAttribute("class", a.pu.g.getAttribute("class")); a.pu.g = g; continue; }
        const g = figure.cloneNode(true); g.setAttribute("class", a.g.getAttribute("class")); a.g = g; a.ring = g.querySelector(".pr");
      }
      if (amb) { ambG.classList.toggle("siren", amb.g.classList.contains("siren")); amb.g = ambG; } else ambG.remove();
    } else {
      populate();
      const n = (first ? warm : 2) * 30;
      for (let i = 0; i < n; i++) tick(1 / 30, true);
    }
    first = false;
    draw(); hud(true);
    requestAnimationFrame(() => requestAnimationFrame(() => plan.classList.remove("still")));
  };

  /* ---------- Le jeu ----------
     Toutes les durées du service sont celles du moteur de Pouls (pouls.js), en minutes d'horloge ;
     les trajets, eux, se font à pied, dans le plan. */
  const MIN = 3;                                  // minutes d'horloge par seconde, à 1×
  const LIE = .5;                                 // secondes pour monter sur un lit ou en descendre
  const V = { doc: 56, iao: 56, br: 46, amb: 40 };
  const MAX = { doc: 5, iao: 2, br: 4 };
  const NAME = { doc: ["médecin", "médecins"], iao: ["infirmière d'accueil", "infirmières d'accueil"], br: ["brancardier", "brancardiers"] };
  const ease = (u) => u * u * (3 - 2 * u);
  const sec = (m) => m / MIN;
  const expo = (rate) => -Math.log(1 - Math.random()) / rate;
  const dist = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);
  const end = (loc) => loc.in[loc.in.length - 1];
  const rate = (share) => P.LAMBDA[hourOf(clock)] / 60 * MIN * share; // arrivées par seconde simulée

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

  // Un acteur : il suit un chemin, glisse d'un endroit à un autre (lit, brancard, table), ou attend ;
  // then est appelé quand c'est fini.
  const mk = (kind, x, y, extra) => { const a = { kind, x, y, z: 0, path: [], seq: ++seq, lane: 0, age: 0, then: null, until: 0, ...extra }; ags.push(a); return a; };
  const go = (a, path, then = null) => { a.path = path; a.then = then; a.until = 0; };
  const wait = (a, s, then = null) => { a.until = t + s; a.then = then; };
  const slide = (a, to, z1, then = null, dur = LIE) => { a.sl = { x0: a.x, y0: a.y, z0: a.z, x1: to[0], y1: to[1], z1, t0: t, dur }; a.then = then; a.until = 0; };
  const kill = (a) => { const i = ags.indexOf(a); if (i >= 0) ags.splice(i, 1); if (a.g) a.g.remove(); if (a.pu) a.pu.g.remove(); a.dead = true; };

  const person = (cls, x, y, extra) => { const g = figure.cloneNode(true); g.setAttribute("class", cls); const a = mk("walk", x, y, { g, ...extra }); a.ring = g.querySelector(".pr"); return a; };
  const patient = (info, x, y) => person("pt", x, y, { info, grav: 0, v: L.speed * (.9 + .2 * Math.random()), lane: -4 + 9 * Math.random(), st: "in", pt: true });
  const showGrav = (p) => { p.grav = p.info.grav; p.g.classList.add("g" + p.grav); };
  const PUSH = 8.6; // le pousseur, à cette distance du centre du brancard
  const axis = (dir) => (dir[1] === "x" ? [dir[0] === "+" ? 1 : -1, 0] : [0, dir[0] === "+" ? 1 : -1]);
  const cart = (role, x, y, dir) => {
    const g = figure.cloneNode(true), [ux, uy] = axis(dir);
    g.setAttribute("class", "pt staff " + role);
    return mk("gur", x, y, { role, dir, v: V[role], rider: null, key: "", st: "in", pu: { g, ang: Math.atan2(-uy, -ux), x: x - ux * PUSH, y: y - uy * PUSH } });
  };
  // Le pousseur se tient derrière le brancard ; quand celui-ci change de sens, il en fait le tour à pied.
  const push = (G, dt) => {
    const P_ = G.pu, [ux, uy] = axis(G.dir), want = Math.atan2(-uy, -ux);
    let d = want - P_.ang; d = Math.atan2(Math.sin(d), Math.cos(d));
    P_.ang += Math.sign(d) * Math.min(Math.abs(d), 7 * dt);
    P_.x = G.x + Math.cos(P_.ang) * PUSH; P_.y = G.y + Math.sin(P_.ang) * PUSH;
  };
  const prio = (a, b) => b.grav - a.grav || a.c0 - b.c0;
  // Les durées vraiment mesurées dans le plan, en minutes d'horloge : de quoi caler le moteur de Pouls.
  const meter = {};
  const note = (k2, m) => { const e = meter[k2] || (meter[k2] = { n: 0, s: 0 }); e.n++; e.s += m; };

  /* ---------- L'équipe ---------- */
  const homes = (role) => (role === "doc" ? L.poste : role === "iao" ? L.desk : L.base);
  const freeSpot = (role) => homes(role).find((s) => !s.by) || homes(role)[0];
  const hire = (role, home) => {
    const sp = freeSpot(role), [hx, hy] = end(sp.loc), [sx, sy] = end(L.spawn);
    const a = role === "br" ? cart("br", sx, sy, sp.dir) : person("pt staff " + role, sx, sy, { v: V[role] });
    a.role = role; a.spot = sp; sp.by = a;
    const settle = () => { a.at = sp.loc; a.st = role === "iao" ? "desk" : "idle"; };
    if (home) { a.x = hx; a.y = hy; a.age = 9; settle(); }
    else { a.at = L.spawn; a.st = "come"; a.fade = true; go(a, route(L.spawn, sp.loc, role === "br" ? 0 : 1), settle); }
  };
  const leave = (a) => {
    if (a.spot) { a.spot.by = null; a.spot = null; }
    a.st = "leave";
    go(a, route(a.at, L.spawn, 1), () => kill(a));
  };
  const goHome = (a) => {
    if (a.leaving) return leave(a);
    const sp = freeSpot(a.role); sp.by = a; a.spot = sp; a.st = "home";
    go(a, route(a.at, sp.loc, a.role === "br" ? 0 : 1), () => { a.at = sp.loc; a.st = "idle"; if (a.job) { note(a.job, clock - a.t0); a.job = null; } });
  };
  const idle = (a) => a.st === "idle" || (a.st === "desk" && !a.busy);
  const staffing = () => {
    const h = hourOf(clock);
    for (const role of ROLES) {
      const on = ags.filter((a) => a.role === role && !a.leaving), want = sched[role][h];
      for (let i = on.length; i < want; i++) hire(role, false);
      if (on.length > want) {
        const order = on.filter(idle).concat(on.filter((a) => !idle(a)));
        for (let i = 0; i < on.length - want; i++) { const a = order[i]; a.leaving = true; if (idle(a)) leave(a); }
      }
    }
  };

  /* ---------- Le parcours du patient ---------- */
  const qAt = (i) => L.Q[Math.min(i, L.Q.length - 1)];
  const walkIn = () => {
    const p = patient(trace(Math.random, false), ...L.street.far);
    p.c0 = clock + MIN * dist(L.street.far, L.street.start) / p.v; // l'heure où il passe la porte
    p.st = "q"; p.fade = true;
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
  // Un box se libère : le plus grave passe d'abord, puis celui qui attend depuis le plus longtemps.
  const callBoxes = () => {
    if (t < nextCall) return;
    const b = boxes.find((x) => !x.who);
    if (!b) return;
    let best = null;
    for (const a of ags) {
      const p = a.kind === "gur" ? (a.st === "park" ? a.rider : null) : a.st === "wait" && !a.sl ? a : null;
      if (p && (!best || prio(p, best.p) < 0)) best = { a, p };
    }
    if (!best) return;
    nextCall = t + .45;
    const { a, p } = best;
    b.who = p; p.box = b;
    if (a.kind === "gur") {
      a.st = "toBox";
      go(a, route(L.amb.park, b.loc), () => unload(a, b.c, BED_H, () => { p.st = "needDoc"; p.inBed = true; }, () => ambBack(a, b)));
    } else {
      const s = p.seat; s.who = null; p.seat = null; p.st = "toBox";
      const t0 = clock, walk = () => go(p, route(s.loc, b.loc, p.lane), () => { note("walk", clock - t0); p.st = "climb"; slide(p, b.c, BED_H, () => { p.st = "needDoc"; p.inBed = true; }); });
      if (p.z > 0) slide(p, [p.x, p.y], 0, walk, .2); else walk();
    }
  };
  // Le médecin libre le plus proche de son tour va au box du patient le plus prioritaire.
  const callDocs = () => {
    const need = ags.filter((p) => p.pt && p.st === "needDoc" && !p.doc).sort(prio);
    for (const d of ags) {
      if (!need.length) return;
      if (d.role !== "doc" || d.leaving || !(d.st === "idle" || d.st === "free")) continue;
      const p = need.shift();
      p.doc = d; d.st = "go"; const t0 = clock;
      if (d.spot) { d.spot.by = null; d.spot = null; }
      go(d, route(d.at, p.box.doc, 1), () => {
        d.at = p.box.doc; d.st = "exam"; p.st = "exam"; seen(p); note("docwalk", clock - t0);
        const dur = sec(P.EXAM * p.info.fe); p.prog = { t0: t, dur };
        wait(d, dur, () => { p.prog = null; p.doc = null; afterExam(p); d.st = "free"; d.freeT = t; });
      });
    }
  };
  const seen = (p) => { const w = clock - p.c0; p.seen = true; waits.push(w); if (waits.length > 15) waits.shift(); log.push({ c0: p.c0, w }); if (log.length > 600) log.shift(); };
  const afterExam = (p) => {
    if (p.info.scan) { p.st = "needBr"; p.job = "scan"; p.req = t; }
    else { p.st = "res"; wait(p, sec(P.RES * p.info.fr), () => done(p)); }
  };
  const done = (p) => {
    if (p.info.hosp) { p.st = "needBr"; p.job = "hosp"; p.req = t; return; }
    const b = p.box; p.st = "getup"; p.inBed = false;
    slide(p, b.side, 0, () => {
      b.who = null; p.box = null; p.st = "out";
      go(p, route(b.loc, L.exit, p.lane), () => kill(p));
    });
  };
  // Les brancardiers : au scanner (s'il est libre), ou à l'étage par l'ascenseur.
  const callBr = () => {
    const jobs = ags.filter((p) => p.pt && p.st === "needBr").sort((a, b) => b.grav - a.grav || a.req - b.req);
    for (const p of jobs) {
      if (p.job === "scan" && scanBusy) continue;
      const G = ags.find((a) => a.role === "br" && a.st === "idle" && !a.leaving);
      if (!G) return;
      p.st = "waitBr"; if (p.job === "scan") scanBusy = p; G.t0 = clock; G.job = p.job;
      G.st = "job"; if (G.spot) { G.spot.by = null; G.spot = null; }
      const b = p.box;
      go(G, route(G.at, b.loc), () => { G.at = b.loc; load(G, p, () => (p.job === "scan" ? toScan(G, p, b) : toLift(G, p, b))); });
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
  const toLift = (G, p, b) => {
    b.who = null; p.box = null;
    go(G, route(b.loc, L.lift), () => {
      G.hidden = true; G.rider = null; kill(p);
      wait(G, sec(P.AWAY), () => { G.hidden = false; G.at = L.lift; G.age = 0; goHome(G); });
    });
  };
  const toScan = (G, p, b) => go(G, route(b.loc, L.scan.loc), () => {
    G.at = L.scan.loc;
    unload(G, L.scan.table, TABLE_H, () => {
      p.st = "scan"; const dur = sec(P.SCAN); p.prog = { t0: t, dur };
      wait(p, dur, () => {
        p.prog = null;
        load(G, p, () => {
          scanBusy = null;
          go(G, route(L.scan.loc, b.loc), () => {
            G.at = b.loc;
            unload(G, b.c, BED_H, () => { p.st = "res"; p.inBed = true; wait(p, sec(P.RES * p.info.fr), () => done(p)); }, () => goHome(G));
          });
        });
      });
    });
  });

  // Une ambulance à la fois : elle arrive, son brancard entre et attend un box, revient, elle repart.
  const callAmb = () => {
    if (amb || !L) return false;
    const [x, y] = L.amb.inn[0];
    amb = { x, y, path: L.amb.inn.slice(1).map((q) => [...q]), v: 0, top: 150, state: "in", g: ambG };
    amb.g.classList.add("siren");
    syncAmb();
    return true;
  };
  const ambBack = (G, b) => go(G, [...route(b.loc, L.amb.park), ...L.amb.toPark.slice(0, -1).reverse().map((q) => [...q]), [...L.amb.rear]], () => {
    kill(G);
    if (amb) { amb.state = "out"; amb.path = L.amb.out.map((q) => [...q]); }
  });
  const step = (o, d) => { // avance o le long de son chemin, retient le sens de la marche
    let s = d;
    while (s > 0 && o.path.length) {
      const [tx, ty] = o.path[0], dx = tx - o.x, dy = ty - o.y, dd = Math.hypot(dx, dy);
      if (dd > .01) o.dir = Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? "+x" : "-x") : (dy > 0 ? "+y" : "-y");
      if (dd <= s) { o.x = tx; o.y = ty; o.path.shift(); s -= dd; } else { o.x += dx / dd * s; o.y += dy / dd * s; s = 0; }
    }
  };
  const left = (o) => { let d = 0, x = o.x, y = o.y; for (const [px, py] of o.path) { d += Math.hypot(px - x, py - y); x = px; y = py; } return d; };

  // La scène de départ : l'équipe à son poste, des box occupés, quelques patients déjà assis.
  const populate = () => {
    ags = []; deskQ = []; amb = null; scanBusy = null; ambG.remove();
    nextArrival = 0; nextAmb = 4 + Math.random() * 6; nextCall = 0;
    for (const role of ROLES) for (let i = 0; i < sched[role][hourOf(clock)]; i++) hire(role, true);
    boxes.forEach((b, i) => {
      if (i === 2) return;
      const p = patient(trace(Math.random, false), ...b.c);
      showGrav(p); p.c0 = clock - 40 - 60 * Math.random(); p.seen = true; p.z = BED_H; p.box = b; b.who = p; p.inBed = true;
      p.info.scan = false; p.st = "res"; wait(p, Math.random() * sec(P.RES * 1.4), () => done(p));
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
    t += dt; clock += dt * MIN;

    if (t > nextArrival) { walkIn(); nextArrival = t + expo(rate(1 - P.AMB)); }
    if (!amb && t > nextAmb) callAmb();
    staffing(); desk(); callBoxes(); callDocs(); callBr();
    for (const d of ags) if (d.role === "doc" && d.st === "free" && t - d.freeT > .15) goHome(d);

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
        step(a, s);
        if (a.pu) push(a, dt);
        if (a.path.length) continue;
      } else if (a.pu) push(a, dt);
      if (a.then && (!a.until || t >= a.until)) { const f = a.then; a.then = null; a.until = 0; f(); }
    }

    // L'ambulance : elle freine à l'approche, attend son brancard, repart en accélérant.
    if (amb) {
      const d = left(amb);
      amb.v = amb.state === "in" ? Math.min(amb.top, 6 + 1.6 * d) : amb.state === "out" ? Math.min(amb.top, amb.v + 70 * dt) : 0;
      step(amb, amb.v * dt);
      if (amb.state === "in" && !amb.path.length) {
        amb.state = "stop"; amb.g.classList.remove("siren");
        const [x, y] = L.amb.rear, G = cart("amb", x, y, L.amb.ax ? "-x" : "-y"); G.fade = true;
        const p = patient(trace(Math.random, true), x, y);
        showGrav(p); p.hidden = true; p.c0 = clock; p.st = "amb"; G.rider = p;
        go(G, L.amb.toPark.map((q) => [...q]), () => { G.st = "park"; });
      } else if (amb.state === "out" && !amb.path.length) {
        amb.g.remove(); amb = null; nextAmb = t + expo(rate(P.AMB));
      }
    }

    // L'attente : la vraie, moyenne des derniers patients vus par un médecin ; ceux qui attendent encore la tirent vers le haut.
    let sum = 0, cnt = 0;
    for (const w of waits) { sum += w; cnt++; }
    const avg = cnt ? sum / cnt : 0;
    for (const p of ags) if (p.pt && !p.seen && p.c0 < clock && clock - p.c0 > avg) { sum += clock - p.c0; cnt++; }
    const target = cnt ? sum / cnt : 10;
    waitAvg += (target - waitAvg) * Math.min(1, dt * 1.2);
    if (!Number.isFinite(waitAvg)) waitAvg = target;
    if (!frozen) pouls();
  };

  /* ---------- Le dessin ----------
     Tout ce qui bouge est glissé dans la pile, juste devant ce qu'il cache et derrière ce qui le cache. */
  const sbb = (b) => [k.iso(b.x, b.y + b.d, b.z)[0], k.iso(b.x, b.y, b.z + b.h)[1], k.iso(b.x + b.w, b.y, b.z)[0], k.iso(b.x + b.w, b.y + b.d, b.z)[1]];
  const slotOf = (pb, sum, bb, pad) => {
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
  // La règle varie sans à-coup avec la position : personne ne passe derrière le décor une image sur deux.
  const order = (a, b) => {
    const ox = Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x), oy = Math.min(a.y + a.d, b.y + b.d) - Math.max(a.y, b.y), oz = Math.min(a.z + a.h, b.z + b.h) - Math.max(a.z, b.z);
    const m = Math.min(ox, oy, oz);
    if (m === oz) return a.z + a.h / 2 < b.z + b.h / 2 ? -1 : 1;
    if (m === ox) return a.x + a.w / 2 < b.x + b.w / 2 ? -1 : 1;
    return a.y + a.d / 2 < b.y + b.d / 2 ? -1 : 1;
  };
  const place = (g, pb, act) => {
    const sum = pb.x + pb.w / 2 + pb.y + pb.d / 2 + pb.z + pb.h / 2, bb = sbb(pb);
    let slot = slotOf(pb, sum, bb, 0);
    if (slot < 0) slot = slotOf(pb, sum, bb, 14 * sc);
    act.push({ g, slot: slot < 0 ? st.length : slot, sum, pb });
  };
  const syncAmb = () => { if (amb) { const s = k.shift(amb.x, amb.y, 0); amb.g.setAttribute("transform", `translate(${s.x} ${s.y})`); } };
  const fadeOut = (a) => (a.path.length === 1 && (a.st === "out" || a.st === "leave") ? Math.min(1, Math.hypot(a.path[0][0] - a.x, a.path[0][1] - a.y) / 40) : 1);
  const draw = () => {
    if (!solids) return;
    const act = [];
    for (const a of ags) {
      if (a.hidden) { if (a.g && a.g.parentNode) a.g.remove(); if (a.pu && a.pu.g.parentNode) a.pu.g.remove(); continue; }
      if (a.kind === "gur") {
        const key = a.dir + (a.rider ? 1 : 0);
        if (a.key !== key) { const g = tpl[key].cloneNode(true); if (a.g && a.g.parentNode) a.g.replaceWith(g); a.g = g; a.key = key; a.gc = ""; }
        const gc = a.rider ? "gur g" + a.rider.grav : "gur";
        if (a.gc !== gc) { a.g.setAttribute("class", gc); a.gc = gc; }
        const s = k.shift(a.x, a.y, 0);
        a.g.setAttribute("transform", `translate(${s.x} ${s.y})`);
        const o = Math.min(a.fade ? a.age / .5 : 1, fadeOut(a)).toFixed(2);
        if (a.os !== o) { a.os = o; a.g.setAttribute("opacity", o); a.pu.g.setAttribute("opacity", o); }
        const ps = k.shift(a.pu.x, a.pu.y, 0);
        a.pu.g.setAttribute("transform", `translate(${ps.x} ${ps.y})`);
        place(a.pu.g, { x: a.pu.x - R, y: a.pu.y - R, z: 0, w: 2 * R, d: 2 * R, h: 8 }, act);
        const ax = a.dir[1] === "x";
        place(a.g, ax ? { x: a.x - 6.5, y: a.y - 2.6, z: 0, w: 13, d: 5.2, h: a.rider ? 11 : 3.3 } : { x: a.x - 2.6, y: a.y - 6.5, z: 0, w: 5.2, d: 13, h: a.rider ? 11 : 3.3 }, act);
        continue;
      }
      const s = k.shift(a.x, a.y, a.z);
      a.g.setAttribute("transform", `translate(${s.x} ${s.y})`);
      // Un fondu en arrivant de la rue et en la rejoignant ; aucun ailleurs : on monte sur le lit, on en descend.
      const o = Math.min(a.fade ? a.age / .8 : 1, fadeOut(a)).toFixed(2);
      if (a.os !== o) { a.os = o; a.g.setAttribute("opacity", o); }
      if (a.prog) {
        const f = Math.min(1, (t - a.prog.t0) / a.prog.dur).toFixed(2);
        if (a.pf !== f) { a.pf = f; a.ring.setAttribute("stroke-dasharray", `${f} 1`); }
      }
      const busy = !!a.prog;
      if (a.busy_ !== busy) { a.busy_ = busy; a.g.classList.toggle("busy", busy); }
      place(a.g, { x: a.x - R, y: a.y - R, z: a.z, w: 2 * R, d: 2 * R, h: 8 }, act);
    }
    // Un lit se teinte quand un patient y est installé, pas avant, pas après.
    for (const b of boxes) { const on = !!(b.who && b.who.inBed); if (b.on !== on) b.g.classList.toggle("on", (b.on = on)); }
    if (amb) {
      syncAmb();
      place(amb.g, L.amb.ax ? { x: amb.x, y: amb.y, z: 0, w: 27, d: 11, h: 10 } : { x: amb.x, y: amb.y, z: 0, w: 11, d: 27, h: 10 }, act);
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
  };

  /* ---------- Pouls ----------
     Toutes les heures d'horloge, Pouls rejoue les douze heures qui viennent à partir de l'état du service,
     avec l'équipe prévue puis avec chaque renfort ou retrait possible, et propose le meilleur. Une fois
     appliqué, il compare ce qu'il avait prévu sans le changement à l'attente vraiment mesurée. */
  let adv = null, nextAdv = 0, thinking = false;
  const hh = (h) => { h = ((h % 24) + 24) % 24; return h ? `${h} h` : "minuit"; };
  const fmt = (m) => { m = Math.max(0, Math.round(m)); return m < 60 ? `${m} min` : `${Math.floor(m / 60)} h ${String(m % 60).padStart(2, "0")}`; };
  const euros = (v) => `${Math.abs(Math.round(v)).toLocaleString("fr-FR")} €`;
  const who = (role, n) => `${n} ${NAME[role][n > 1 ? 1 : 0]}`;
  const snapshot = () => {
    const init = { tri: [], box: [], doc: [], beds: [], docs: [], brs: [] };
    for (const a of ags) {
      if (a.role === "br" && !idle(a) && a.st !== "come") init.brs.push(10);
      if (a.role === "doc" && a.st === "exam") init.docs.push(Math.max(1, (a.until - t) * MIN));
      if (!a.pt) continue;
      const p = { t: a.c0, ...a.info };
      if (["q", "toTri", "tri"].includes(a.st)) init.tri.push(p);
      else if (["toSeat", "wait", "amb"].includes(a.st) || (a.st === "climb" && !a.box)) init.box.push(p);
      else if (["toBox", "needDoc"].includes(a.st) || (a.st === "climb" && !a.seen)) init.doc.push(p);
      else if (a.st === "exam") init.beds.push(P.EXAM / 2 + P.RES);
      else if (a.st === "res") init.beds.push(Math.max(1, (a.until - t) * MIN));
      else if (["needBr", "waitBr", "ride", "scan", "climb"].includes(a.st)) init.beds.push(20);
    }
    return init;
  };
  const think = () => {
    thinking = true; card();
    setTimeout(() => {
      const r = advise({ now: clock, sched, init: snapshot() });
      thinking = false;
      adv = r.best ? { ...r.best, st: "show", a: r.best.start * 60, b: (r.best.start + r.best.len) * 60, at: clock } : { st: "ok", base: r.base, until: clock + 90 };
      card(); team();
    }, 20);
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
    for (const e of log) if (e.c0 >= adv.a && e.c0 < adv.b + 60) { s += e.w; c++; }
    for (const p of ags) if (p.pt && !p.seen && p.c0 >= adv.a && p.c0 < adv.b + 60) { s += clock - p.c0; c++; }
    return c >= 3 ? s / c : null;
  };

  /* ---------- Les commandes ---------- */
  const $ = (s) => app.querySelector(s);
  const clockEl = $(".clock"), kpiEl = $(".kpi"), qEl = $(".q"), costEl = $(".cost b");
  const pc = $(".pouls"), pst = pc.querySelector(".pst"), pmsg = pc.querySelector(".pmsg"), pwhat = pc.querySelector(".pwhat"), pnum = pc.querySelector(".pnum"), pgo = pc.querySelector(".go"), pno = pc.querySelector(".no");
  const roles = Object.fromEntries(ROLES.map((r) => {
    const box = app.querySelector(`.role[data-r="${r}"]`), day = box.querySelector(".day");
    for (let h = 0; h < 24; h++) day.appendChild(document.createElement("i"));
    return [r, { box, n: box.querySelector("b"), cells: [...day.children] }];
  }));
  const shown = {};
  const put = (key, e, v) => { if (shown[key] !== v) { shown[key] = v; e.textContent = v; } };
  const team = () => {
    const h = hourOf(clock), win = adv && (adv.st === "show" || adv.st === "applied") ? adv : null;
    let cost = 0;
    for (const r of ROLES) {
      const R_ = roles[r];
      put("n" + r, R_.n, String(sched[r][h]));
      R_.cells.forEach((c, i) => {
        const n = sched[r][i], inWin = win && win.role === r && [...Array(win.len)].some((_, j) => (win.start + j) % 24 === i);
        c.style.setProperty("--n", n + (inWin && win.st === "show" ? win.d : 0));
        c.className = (i === h ? "now " : "") + (inWin ? (win.st === "show" ? "pv" : "ap") : "");
      });
      R_.box.classList.toggle("hint", !!(win && win.st === "show" && win.role === r));
      cost += sched[r].reduce((s, n) => s + n, 0) * P.COST[r];
    }
    put("cost", costEl, euros(cost));
  };
  const card = () => {
    let s = "", m = "", w = "", num = "", act = false;
    if (thinking && !adv) { s = "Analyse"; m = "Pouls rejoue les 12 prochaines heures…"; }
    else if (!adv) { s = ""; m = "Pouls surveille le service."; }
    else if (adv.st === "ok") { s = "Rien à changer"; m = `L'équipe prévue tient. Attente prévue : ${fmt(adv.base)}.`; }
    else {
      w = `${adv.d > 0 ? "+" : "−"} 1 ${NAME[adv.role][0]} de ${hh(adv.start)} à ${hh(adv.start + adv.len)}`;
      if (adv.st === "show") {
        s = adv.d > 0 ? "Blocage prévu" : "Économie possible";
        m = adv.d > 0 ? `Sans changement : ${fmt(adv.baseW)} d'attente de ${hh(adv.start)} à ${hh(adv.start + adv.len)}.` : `Les ${NAME[adv.role][1]} auront peu à faire de ${hh(adv.start)} à ${hh(adv.start + adv.len)}.`;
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
  const hud = (force) => {
    const cm = Math.floor(clock) % 1440;
    put("clock", clockEl, `${String(Math.floor(cm / 60)).padStart(2, "0")}:${String(cm % 60).padStart(2, "0")}`);
    put("kpi", kpiEl, fmt(waitAvg));
    put("q", qEl, String(ags.reduce((n, p) => n + (p.pt && !p.seen ? 1 : 0), 0)));
    for (const p of ags) if (p.pt) {
      const long = !p.seen && clock - p.c0 > (p.grav ? P.TARGET[p.grav] : 30);
      if (p.long !== long) p.g.classList.toggle("long", (p.long = long));
    }
    const h = hourOf(clock);
    if (force || shown.h !== h) { shown.h = h; team(); }
    if (adv && adv.st !== "show") card();
  };

  pgo.addEventListener("click", () => {
    if (!adv || adv.st !== "show") return;
    for (let j = 0; j < adv.len; j++) { const h = (adv.start + j) % 24; sched[adv.role][h] = Math.max(P.MIN_STAFF[adv.role], Math.min(MAX[adv.role], sched[adv.role][h] + adv.d)); }
    adv.st = "applied"; card(); team();
  });
  pno.addEventListener("click", () => { adv = null; nextAdv = clock + 120; card(); team(); });
  for (const r of ROLES) for (const b of roles[r].box.querySelectorAll("button")) b.addEventListener("click", () => {
    const d = b.classList.contains("p") ? 1 : -1;
    sched[r] = sched[r].map((n) => Math.max(P.MIN_STAFF[r], Math.min(MAX[r], n + d)));
    if (adv && (adv.st === "show" || adv.st === "ok")) { adv = null; nextAdv = clock + 10; }
    card(); team();
  });
  for (const b of app.querySelectorAll(".spd button")) b.addEventListener("click", () => {
    speed = +b.dataset.s;
    for (const o of app.querySelectorAll(".spd button")) o.classList.toggle("on", o === b);
    app.classList.toggle("paused", !speed);
  });

  // La scène démarre déjà vivante : quelques secondes simulées d'avance. Elle est redessinée quand le cadre change de taille.
  fit();
  build();
  card();
  let rz = 0;
  new ResizeObserver(() => {
    const rc = plan.getBoundingClientRect();
    clearTimeout(rz);
    if (W && Math.abs(rc.width - W) < .04 * W && Math.abs(rc.height - Hh) < .04 * Hh && rc.width / rc.height < 1.25 === W / Hh < 1.25) return;
    rz = setTimeout(build, 140);
  }).observe(plan);
  let last = performance.now(), hudT = 0;
  const frame = (now) => {
    requestAnimationFrame(frame);
    const dt = Math.max(0, Math.min(.05, (now - last) / 1000)); last = now;
    for (let i = 0; i < speed; i++) tick(dt);
    draw();
    if ((hudT += dt) > .12) { hudT = 0; hud(); }
  };
  requestAnimationFrame(frame);
  window.__sim = {
    get t() { return t; }, get clock() { return clock; }, get ags() { return ags; }, get boxes() { return boxes; }, get adv() { return adv; },
    get sched() { return sched; }, get waitAvg() { return waitAvg; }, get log() { return log; }, get amb() { return amb; }, meter, callAmb, tick, draw, hud,
  };
  addEventListener("resize", () => fit());
  document.fonts.ready.then(() => fit());
}
