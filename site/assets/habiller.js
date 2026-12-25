// Des petites gens dans la page : elles marchent sur les cadres et les titres, s'y assoient, attendent, jouent, se font soigner ; des maquettes
// et des arbres dans les marges. Tout vient du jeu, dessiné d'avance (art/figurines.py) : ici, on place et on tourne les images.
//
//   data-perche   le haut de l'élément est un sol. Sur un titre, le haut des capitales de la première ligne.
//   data-sol      le bas de l'élément est un sol (data-sol="12" : 12 px plus haut) ; il y pousse aussi une plante.
//   les marges    d'elles-mêmes, dès qu'elles font plus de 120 px.
//
// Rare : trois scènes à l'écran, deux sur téléphone. Jamais sur un texte ni un bouton : les mots sont mesurés un par un. Une seule boucle, arrêtée
// quand rien n'est à l'écran, quand l'onglet est caché ou que le jeu est en plein écran. ?figurines=12 fixe le hasard, pour les essais.
const V = "?v=69", BASE = new URL("figurines/", import.meta.url).href, { min, max, floor, round, random, abs } = Math, R = document.documentElement;
const graine = new URLSearchParams(location.search).get("figurines"); let g = graine == null ? 0 : (parseInt(graine) || 0) * 7919 + 17;
const h = graine == null ? random : () => { g = (g + 0x6D2B79F5) | 0; let t = Math.imul(g ^ (g >>> 15), 1 | g); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
const entre = (a, b) => a + (b - a) * h(), melange = (l) => { l = [...l]; for (let i = l.length - 1; i > 0; i--) { const j = floor(h() * (i + 1)); [l[i], l[j]] = [l[j], l[i]]; } return l; };
const calme = matchMedia("(prefers-reduced-motion:reduce)"), petit = matchMedia("(max-width:760px)");

let S = null, couche = null, ech = 1, places = [], obst = [], W = 0;
const usees = new Set(), vues = new Map(), feuilles = new Map();
const charge = (nom) => { let p = feuilles.get(nom); if (!p) { const im = new Image(); im.src = BASE + nom + ".webp" + V; feuilles.set(nom, (p = im.decode().then(() => im.src))); p.catch(() => feuilles.delete(nom)); } return p; };

/* ---------- Mesurer la page ---------- */
const toile = document.createElement("canvas").getContext("2d"), polices = new Map();
/** Où sont les capitales et la ligne de base dans la boîte d'une ligne de texte. */
const police = (el) => { const s = getComputedStyle(el), k = `${s.fontStyle} ${s.fontWeight} ${s.fontSize} ${s.fontFamily}`; let m = polices.get(k); if (!m) { toile.font = k; const q = toile.measureText("H"), p = toile.measureText("p"), a = q.fontBoundingBoxAscent, d = q.fontBoundingBoxDescent; polices.set(k, (m = { h: a + d, a, cap: q.actualBoundingBoxAscent, bas: p.actualBoundingBoxDescent })); } return m; };
/** Les mots, serrés sur leur encre, et tout ce qui se clique, en coordonnées de la couche. */
const obstacles = (O) => {
  const l = [], T = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT, { acceptNode: (n) => (n.data.trim() && !n.parentElement.closest("script,style,noscript,.figurines,.jeu,.drop") ? 1 : 2) }), r = document.createRange();
  while (T.nextNode()) { const n = T.currentNode, m = police(n.parentElement); r.selectNodeContents(n); for (const q of r.getClientRects()) if (q.width > 1) { const b = q.top + (q.height - m.h) / 2 + m.a; l.push([q.left - O.left, b - m.cap - O.top, q.right - O.left, b + m.bas - O.top, n.parentElement]); } }
  for (const e of document.querySelectorAll(".btn,button,summary,.bar,.avis,input,select,iframe,video,table")) if (!e.closest(".jeu")) { const q = e.getBoundingClientRect(); if (q.width) l.push([q.left - O.left, q.top - O.top, q.right - O.left, q.bottom - O.top]); }
  return l;
};
/** sauf : le titre sur lequel on marche ne gêne pas. */
const libre = (x0, y0, x1, y1, sauf) => { for (const o of obst) if (o[4] !== sauf && o[0] < x1 && o[2] > x0 && o[1] < y1 && o[3] > y0) return false; return true; };
/** Le dessus des lettres, point par point : de combien il est sous les capitales. On marche dessus, les jambages compris. */
const relief = (un, r, m, O, el) => {
  const X = floor(min(...un.map((q) => q.left)) - O.left) - 30, N = 60 + floor(max(...un.map((q) => q.right)) - O.left) - X, H = new Float32Array(N), t0 = un[0].top, T = document.createTreeWalker(el, NodeFilter.SHOW_TEXT); toile.font = (({ fontStyle: a, fontWeight: b, fontSize: c, fontFamily: d }) => `${a} ${b} ${c} ${d}`)(getComputedStyle(el));
  while (T.nextNode()) for (let i = 0, n = T.currentNode; i < n.length; i++) { r.setStart(n, i); r.setEnd(n, i + 1); const q = r.getBoundingClientRect(); if (abs(q.top - t0) > 6 || !n.data[i].trim()) continue; const h = toile.measureText(n.data[i]).actualBoundingBoxAscent; for (let x = max(0, floor(q.left - O.left) - X); x < min(N, q.right - O.left - X); x++) H[x] = max(H[x], h); }
  return (x, l) => { l += 10; let v = 0; for (let k = -4; k <= 4; k++) { let h = 0; for (let j = max(0, floor(x + k * 2.5 - l - X)); j < min(N, x + k * 2.5 + l - X); j++) h = max(h, H[j]); v += h || m.cap; } return max(-m.cap * .06, m.cap - v / 9); };
};
/** Le sol d'un élément : { x0, x1, y }, et pour un titre le bout de sa première ligne. */
const sol = (el, genre, O) => {
  const q = el.getBoundingClientRect(); if (!q.width || !q.height) return null;
  if (genre === "sol") return { x0: q.left - O.left, x1: q.right - O.left, y: q.bottom - O.top - (parseFloat(el.dataset.sol) || 0) };
  if (genre === "cadre") return { x0: q.left - O.left, x1: q.right - O.left, y: q.top - O.top };
  const r = document.createRange(); r.selectNodeContents(el); const l = [...r.getClientRects()].filter((q) => q.width > 1); if (!l.length) return null;
  const m = police(el), t = l[0].top, un = l.filter((q) => abs(q.top - t) < 6), b = t + (l[0].height - m.h) / 2 + m.a; return { x0: min(...un.map((q) => q.left)) - O.left, x1: max(...un.map((q) => q.right)) - O.left, y: b - m.cap - O.top, relief: relief(un, r, m, O, el) };
};
const mesurer = () => {
  if (!couche) return; W = R.clientWidth; ech = petit.matches ? .7 : 1; polices.clear(); const O = couche.getBoundingClientRect(); obst = obstacles(O);
  for (const p of places) { if (p.el) p.s = sol(p.el, p.genre, O); for (const f of p.f) f.replacer(); }
  marges(O); reveil();
};

/* ---------- Une image qui bouge ---------- */
class Figure {
  constructor(p, nom, x, sens = 1) { this.p = p; this.nom = nom; this.d = S[nom]; this.x = x; this.sens = sens; this.t = this.d.p ? 0 : h() * 2 * this.d.s; this.k = -1; this.e = document.createElement("i"); this.e.dataset.f = nom; p.f.push(this); this.u = p.s ? (x - p.s.x0) / max(1, p.s.x1 - p.s.x0) : 0; }
  /** Attend sa feuille, puis entre. */
  async montre(net) { let src; try { src = await charge(this.nom); } catch { return this.p.quitte ? this.p.quitte() : this.part(true); } if (this.fini) return; this.e.style.backgroundImage = `url("${src}")`; this.taille(); couche.append(this.e); this.image(true); if (net) this.e.classList.add("net"); else this.e.offsetWidth; this.e.classList.add("la"); }
  taille() { const { w, h, c, r } = this.d, s = this.e.style; s.width = w * ech + "px"; s.height = h * ech + "px"; s.backgroundSize = `${w * c * ech}px ${h * r * ech}px`; }
  get y() { const s = this.p.s; return !s.relief ? s.y : this.d.g === "bout" ? assise(s) : s.y + s.relief(this.x, this.d.p ? 13 * ech : this.d.w * .3 * ech); }
  image(force) {
    const d = this.d; let i = 0;
    if (d.p) i = floor(this.t / d.s * d.n) % d.n; else if (d.n > 1) { const m = 2 * d.n - 2, q = floor(this.t / d.s * (d.n - 1)) % m; i = q < d.n ? q : m - q; }      // va, puis revient
    if (i === this.k && !force) return; this.k = i; const j = d.i ? d.i[i] : i, X = (this.x - (this.sens > 0 ? d.x : -d.x) * ech).toFixed(1), Y = (this.y - d.y * ech).toFixed(1);
    this.e.style.backgroundPosition = `${-(j % d.c) * d.w * ech}px ${-floor(j / d.c) * d.h * ech}px`; this.e.style.transform = `translate(${X}px,${Y}px)` + (this.sens < 0 ? " scaleX(-1)" : "");
  }
  /** Un pas de temps ; en marche, le corps n'avance qu'avec ses images : le pied posé reste où il est. */
  avance(dt) { const d = this.d, k0 = floor(this.t / d.s * d.n); this.t += dt; if (d.p) this.x += (floor(this.t / d.s * d.n) - k0) * d.p / d.n * ech * this.sens; this.image(); }
  replacer() { if (this.p.s && this.p.el) { this.x = this.p.s.x0 + this.u * (this.p.s.x1 - this.p.s.x0); if (this.p.vers != null && this.d.p) this.p.quitte(); } this.taille(); this.image(true); }
  part(net) { if (this.fini) return; this.fini = true; this.e.classList.toggle("net", !!net); this.e.classList.remove("la"); setTimeout(() => this.e.remove(), net ? 0 : 500); this.p.f = this.p.f.filter((f) => f !== this); }
}
/** La place que prend une scène, posée en x : à gauche, à droite, au-dessus et au-dessous de son sol. */
const boite = (nom, sens = 1) => { const d = S[nom], a = d.x * ech, b = (d.w - d.x) * ech; return [sens > 0 ? a : b, sens > 0 ? b : a, d.y * ech, (d.h - d.y) * ech]; };
const tient = (nom, x, y, sens, sous = 0, el = 0) => { const [a, b, c, d] = boite(nom, sens); return x - a > 2 && x + b < W - 2 && (S[nom].g === "bout" ? libre(x - a, y - c, x + b, y - 1, el) && libre(x + 3, y, x + b, y + d) : libre(x - a, y - c, x + b, y + (sous ? d : -1), el)); };

/** Au bout d'un titre, on est assis sur sa dernière lettre, haute ou basse. */
const assise = (s) => s.y + s.relief(s.x1 - 22 * ech, 2 * ech);

/* ---------- Choisir ---------- */
const pris = () => { const n = new Set(); for (const p of places) for (const f of p.f) n.add(f.nom); return n; };
const tirer = (genres, ok) => { const la = pris(), l = melange(Object.keys(S).filter((n) => genres.includes(S[n].g) && !la.has(n) && !(S[n].suite && la.has(S[n].suite)))); return l.find((n) => !usees.has(n) && ok(n)) || l.filter((n) => usees.has(n)).sort((a, b) => vues.get(a) - vues.get(b)).slice(0, 6).find(ok); };
let compte = 0; const prend = (n) => { usees.add(n); vues.set(n, ++compte); if (S[n].suite) { usees.add(S[n].suite); vues.set(S[n].suite, compte); } };
const plafond = () => (petit.matches ? 2 : 3), visibles = () => places.reduce((n, p) => n + (p.f.length && p.vu ? 1 : 0), 0);

/* ---------- Les perches et les sols ---------- */
class Perche {
  constructor(el, genre) { this.el = el; this.genre = genre; this.f = []; this.att = entre(.2, 2.5); }
  get enVue() { const s = this.s; if (!s) return false; const y = s.y + haut; return y > 90 && y < innerHeight - 10; }
  /** Les endroits où cette scène peut se poser, sans toucher un mot. */
  ou(nom, sens) {
    const s = this.s, d = S[nom], [a, b] = boite(nom, sens); if (d.g === "bout") return tient(nom, s.x1 + 4 * ech, assise(s), 1, 1, this.el) ? s.x1 + 4 * ech : null;
    const m = 14 * ech, A = s.x0 + min(a, m), B = s.x1 - min(b, m * 1.6), l = []; for (let x = A; x <= B; x += 9) if (tient(nom, x, s.y, sens, d.g === "bord", this.el)) l.push(x); return l.length ? l[floor(h() * l.length)] : null;
  }
  /** Le plus long passage libre autour de x, à hauteur de ce marcheur. */
  couloir(nom, x) {
    const s = this.s, [a, b] = [max(...boite(nom).slice(0, 2)), 0], ok = (x) => { const c = S[nom].y * ech; return x > s.x0 + 6 && x < s.x1 - 6 && x - a > 0 && x + a < W && libre(x - a, s.y - c, x + a, s.y - 1, this.el); };
    if (x == null) { let best = null, d = null; for (let q = s.x0; q <= s.x1 + 8; q += 8) if (ok(q)) d ??= q; else if (d != null) { if (!best || q - 8 - d > best[1] - best[0]) best = [d, q - 8]; d = null; } return best; }
    if (!ok(x)) return null; let i = x, j = x; while (ok(i - 8)) i -= 8; while (ok(j + 8)) j += 8; return [i, j];
  }
  tente() {
    const T = this.genre === "titre", genres = h() < (T ? .45 : .4) ? ["marche"] : T ? ["bout", "bout", "pose"] : this.genre === "sol" ? ["pose"] : ["bord", "bord", "pose"], long = (petit.matches ? 130 : 210);
    let sens = h() < .5 ? 1 : -1, x = null, c = null;
    const nom = tirer(genres, (n) => { if (S[n].g === "marche") { c = this.couloir(n); return c && c[1] - c[0] > long; } const s = S[n].g === "bout" ? 1 : sens; x = this.ou(n, s); return x != null; }); if (!nom) return false; prend(nom);
    const d = S[nom]; this.vers = null;
    if (d.g === "marche") { const [i, j] = c, a = sens > 0 ? i : j; this.vers = sens > 0 ? j : i; this.f = []; new Figure(this, nom, a, sens).montre(); return true; }
    if (d.g === "bout") sens = 1;
    // Quelqu'un que l'on connaît debout arrive à pied, s'installe, puis repart.
    const m = S[d.suite] && d.suite; if (m) { const k = this.couloir(m, x) || this.couloir(m, x - 26 * ech); if (k && (sens > 0 ? x - k[0] : k[1] - x) > 70) { charge(nom).catch(() => {}); this.fin = nom; this.but = x; this.sf = sens; this.vers = sens > 0 ? min(x, k[1]) : max(x, k[0]); new Figure(this, m, max(k[0], min(k[1], x - sens * entre(90, 260))), sens).montre(); return true; } }
    new Figure(this, nom, x, sens).montre(); this.reste = entre(14, 26); return true;
  }
  quitte() { for (const f of [...this.f]) f.part(); this.fin = null; this.vers = null; this.att = entre(5, 14); }
  pas(dt) {
    if (!this.f.length) { if ((this.att -= dt) <= 0) { this.att = entre(2, 5); if (this.s && this.enVue && visibles() < plafond()) this.tente(); } return; }
    const f = this.f[0]; if (!f.e.isConnected) return; f.avance(dt);
    if (f.d.p) {
      if ((f.x - this.vers) * f.sens < 0) return;
      if (this.fin) { const n = this.fin; this.fin = null; this.vers = null; charge(n).catch(() => {}).then(() => { if (f.fini) return; f.part(true); const q = new Figure(this, n, this.but, this.sf); q.t = 0; q.montre(true); this.reste = entre(12, 24); }); } else this.quitte();
    } else if (this.reste != null && (this.reste -= dt) <= 0) {
      this.reste = null; const m = S[f.d.suite] && f.d.suite, k = m && (this.couloir(m, f.x) || this.couloir(m, f.x - 26 * ech)), s = k && k[1] - f.x > f.x - k[0] ? 1 : -1;
      if (k && max(k[1] - f.x, f.x - k[0]) > 60) { const x = max(k[0], min(k[1], f.x)); charge(m).catch(() => {}).then(() => { if (f.fini) return; f.part(true); this.vers = s > 0 ? k[1] : k[0]; new Figure(this, m, x, s).montre(true); }); } else this.quitte();
    }
  }
}
/* ---------- Ce qui ne bouge pas de place : les marges, les plantes ---------- */
class Fixe {
  constructor(nom, s) { this.f = []; this.s = s; this.nom = nom; }
  get enVue() { const y = this.s.y + haut; return y > -60 && y < innerHeight + 160; }
  pose() { if (this.f.length) return; new Figure(this, this.nom, this.s.x, this.s.sens || 1).montre(); }
  pas(dt) { if (this.f.length && this.f[0].e.isConnected && S[this.nom].n > 1) this.f[0].avance(dt); }
}
let largeur = 0, hauteur = 0;
/** Les marges : une scène par écran et demi environ, d'un côté puis de l'autre. */
const marges = (O) => {
  const m = (document.querySelector("main .bande") || document.querySelector("main > *")), H = document.body.scrollHeight; if (!m) return; const q = m.getBoundingClientRect(), gauche = q.left - O.left, droite = W - (q.right - O.left);
  if (abs(W - largeur) < 2 && abs(H - hauteur) < 240) return; const neuf = abs(W - largeur) >= 2 || !hauteur; largeur = W; hauteur = H;
  if (neuf) { for (const p of places) if (p.marge) for (const f of [...p.f]) f.part(); places = places.filter((p) => !p.marge); }
  const fin = document.querySelector("footer.site"), Y1 = (fin ? fin.getBoundingClientRect().top : H + O.top) - O.top - 40; let cote = h() < .5 ? 0 : 1, y = max(0, ...places.filter((p) => p.marge).map((p) => p.s.y + 700)) || entre(430, 640);
  for (; y < Y1; y += entre(.95, 1.5) * max(620, innerHeight * .8)) {
    cote = 1 - cote; const l = cote ? droite : gauche; if (l < 120) continue;
    const place = l - 28, s = { y, sens: h() < .5 ? 1 : -1, x: 0 }, ok = (n) => { const [a, b, c, d] = boite(n, s.sens); if (a + b > place) return false; const x0 = (cote ? W - l : 0) + 14 + (place - a - b) * entre(.3, .7); s.x = x0 + a; return libre(x0, y - c, x0 + a + b, y + d); };
    const n = places.filter((p) => p.marge && S[p.nom].g === "ilot").length, nom = tirer(n < 3 && h() < .65 ? ["ilot"] : ["jardinet"], ok) || tirer(["jardinet"], ok); if (!nom) continue; ok(nom); prend(nom); const p = new Fixe(nom, s); p.marge = true; places.push(p);
  }
};
/** Une plante au bout d'un sol, une fois pour toutes. */
const planter = (p) => { if (!p.s) return; const s = { y: p.s.y, x: 0 }, n = tirer(["decor"], (n) => { const [a, b, c] = boite(n); if (c > 120 * ech || a + b > (p.s.x1 - p.s.x0) * .4) return false; s.x = h() < .5 ? p.s.x0 + 18 * ech + a : p.s.x1 - 18 * ech - b; return tient(n, s.x, s.y, 1); }); if (!n) return; prend(n); const q = new Fixe(n, s), O = [(s.x - p.s.x0) / (p.s.x1 - p.s.x0)]; Object.defineProperty(q, "s", { get: () => ({ y: p.s?.y ?? -999, x: p.s ? p.s.x0 + O[0] * (p.s.x1 - p.s.x0) : 0 }) }); q.f = []; places.push(q); const x = q.pose; q.pose = function () { x.call(this); if (this.f[0]) this.f[0].replacer = function () { this.x = q.s.x; this.taille(); this.image(true); }; }; };

/* ---------- La boucle ---------- */
let haut = 0, der = 0, raf = 0;
const plein = () => R.classList.contains("jeu-plein"), actif = () => S && !document.hidden && !plein() && !calme.matches;
const voir = () => { haut = couche.getBoundingClientRect().top; let n = 0; for (const p of places) { p.vu = p.enVue; if (p.vu || p.f.length) n++; if (p.nom && p.vu) p.pose(); } return n; };
const tour = (t) => { raf = 0; if (!actif()) return; const dt = min(.1, (t - der) / 1000); der = t; let n = 0; for (const p of places) if (p.vu) { p.pas(dt); n++; } if (n) raf = requestAnimationFrame(tour); };
const reveil = () => { if (!S || !couche || plein()) return; voir(); if (calme.matches) return immobile(); if (!raf && actif() && places.some((p) => p.vu)) { der = performance.now(); raf = requestAnimationFrame(tour); } };
/** Sans animation : les mêmes gens, arrêtés. */
const immobile = () => { for (const p of places) if (p.el && p.vu && !p.f.length && !p.vide && visibles() < plafond()) { const s = h() < .5 ? 1 : -1; let x; const n = tirer(p.genre === "titre" ? ["bout"] : p.genre === "sol" ? ["pose"] : ["bord", "pose"], (n) => (x = p.ou(n, S[n].g === "bout" ? 1 : s)) != null); if (!n) { p.vide = true; continue; } prend(n); const f = new Figure(p, n, x, S[n].g === "bout" ? 1 : s); f.t = 0; f.montre(); } };

const debut = async () => {
  if (!document.querySelector("main")) return;
  try { S = await (await fetch(BASE + "index.json" + V)).json(); } catch { return; }
  await document.fonts?.ready; couche = document.createElement("div"); couche.className = "figurines"; couche.setAttribute("aria-hidden", "true"); document.body.append(couche);
  for (const el of document.querySelectorAll("[data-perche]")) places.push(new Perche(el, /^H\d$/.test(el.tagName) ? "titre" : "cadre")); const sols = [...document.querySelectorAll("[data-sol]")].map((el) => new Perche(el, "sol")); places.push(...sols);
  mesurer(); sols.forEach(planter); reveil();
  let q = 0; const bientot = () => { clearTimeout(q); q = setTimeout(mesurer, 120); };
  new ResizeObserver(bientot).observe(document.body); addEventListener("resize", bientot); document.addEventListener("toggle", mesurer, true); document.addEventListener("animationend", (e) => e.target.matches?.(".in,[data-perche]") && bientot()); addEventListener("load", bientot);
  let d = 0; addEventListener("scroll", () => { if (!d) d = requestAnimationFrame(() => { d = 0; reveil(); }); }, { passive: true }); document.addEventListener("visibilitychange", reveil); calme.addEventListener?.("change", reveil);
  new MutationObserver(reveil).observe(R, { attributes: true, attributeFilter: ["class"] });
};
if (window.requestIdleCallback) requestIdleCallback(debut, { timeout: 2500 }); else setTimeout(debut, 600);
