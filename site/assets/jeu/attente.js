// L'attente : pendant que la scène se charge, le plan du même hôpital se dessine, au même cadrage ; la scène vient ensuite par-dessus en fondu.
// Une salle posée est du travail fait : un fichier arrivé, une étape finie. Rien ne bouge que par transform et opacity, donc hors du fil principal.
const C30 = Math.cos(Math.PI / 6), HAUT = 6.2, SOL = 1.21, calme = matchMedia("(prefers-reduced-motion: reduce)").matches;
export const iso = (x, y, z = 0) => [(x - y) * C30, (x + y) / 2 - z];
const POIDS = [[/^models\.bin/, 2], [/^ville\.bin/, .5], [/\.bin/, 1.5], [/webp/, .4]];      // en Mo, à peu près

/** scene : le cadre qui porte .attente. voir(L, h) rend le cadrage de la vraie caméra : { x, y, k, ox, oy }. */
export function attente(scene, voir) {
  const el = scene.querySelector(".attente"), rien = { plan() {}, etape() {}, suivre() {}, finir() {}, rouvrir() {}, get finie() { return true; } }; if (!el) return rien;
  let P = null, boite = null, salles = [], vues = 0, libre = 0, finie = false, C = null, faites = 0; const lus = new Map();
  // Les gros fichiers arrivés : le navigateur les note tout seul, on ne touche pas au téléchargement.
  const guet = new PerformanceObserver((l) => { for (const { name } of l.getEntries()) { const nom = name.match(/\/art\/([^/?]+)/)?.[1], p = nom && POIDS.find(([m]) => m.test(nom))?.[1]; if (p) lus.set(nom, p); } poser(); });
  const part = () => { let a = 0; for (const p of lus.values()) a += p; return Math.min(1, .15 + .65 * Math.min(1, a / 4.4) + faites); };
  const poser = () => {
    if (finie || !salles.length) return; const n = Math.floor(part() * salles.length), t = performance.now(), pas = Math.min(240, (faites ? 900 : 2600) / Math.max(1, n - vues));
    for (; vues < n; vues++) { libre = Math.max(libre + pas, t); const s = salles[vues]; s.style.transitionDelay = calme ? "0s" : Math.round(libre - t) + "ms"; s.classList.add("la"); }
  };
  const pol = (l, a) => `<polygon points="${l.map((q) => q.map((v) => v.toFixed(1)).join()).join(" ")}" ${a}/>`;
  const dessiner = () => {
    const L = scene.clientWidth, h = scene.clientHeight; if (!P || finie || L < 60 || h < 60) return; C = voir(L, h); const { x: cx, y: cy, k, ox, oy } = C, pt = (x, y, z = SOL) => { const [u, v] = iso(x, y, z); return [ox + (u - cx) * k, oy + (v - cy) * k]; };
    const dehors = (l) => l.every((q) => q[0] < 0) || l.every((q) => q[0] > L) || l.every((q) => q[1] < 0) || l.every((q) => q[1] > h), coins = ([a, b, c, d], z) => [pt(a, b, z), pt(c, b, z), pt(c, d, z), pt(a, d, z)];
    const neuf = document.createElement("div"); neuf.className = "batir"; neuf.style.transformOrigin = `${ox}px ${oy}px`;
    // L'emprise : un seul contour, tracé sous l'aplat.
    neuf.innerHTML = `<svg class="emprise">${P.rects.map((r) => pol(coins(r), `stroke="#8DA2B8" stroke-width="3" stroke-linejoin="round"`)).join("")}${P.rects.map((r) => pol(coins(r), `fill="#F8FBFD" stroke="#F8FBFD"`)).join("")}</svg>`;
    // Un passage court dans chaque couloir.
    if (!calme) P.couloirs.map((c) => [pt(c[0], c[1]), pt(c[2], c[3]), c[1] === c[3]]).filter(([a, b]) => !dehors([a, b])).slice(0, 9).forEach(([a, b, enX], i) => {
      const f = document.createElement("i"), r = `rotate(${enX ? 30 : 150}deg)`, d = Math.hypot(b[0] - a[0], b[1] - a[1]), at = (u) => `translate(${a[0] + (b[0] - a[0]) * u}px,${a[1] + (b[1] - a[1]) * u}px) ${r}`; f.className = "fil"; neuf.append(f);
      f.animate([{ transform: at(0), opacity: 0 }, { transform: at(.2), opacity: 1, offset: .2 }, { transform: at(.8), opacity: 1, offset: .8 }, { transform: at(1), opacity: 0 }], { duration: 1400 + d * 5, delay: 500 + (i * 730) % 2600, iterations: Infinity, fill: "backwards" });
    });
    const l = P.salles.map((s) => { const b = coins(s, SOL), t = coins(s, SOL + HAUT); return { s, b, t, ordre: Math.hypot(s[0] - P.entree[0], (s[1] - P.entree[1]) * .6) }; }).filter((q) => !dehors([...q.b, ...q.t]));
    for (const q of l) {
      const { b, t } = q, x0 = Math.floor(Math.min(b[3][0], t[3][0])) - 1, y0 = Math.floor(t[0][1]) - 1, w = Math.ceil(b[1][0]) + 2 - x0, H = Math.ceil(b[2][1]) + 2 - y0, d = document.createElement("div"); q.d = d; d.className = "piece"; d.style.cssText = `left:${x0}px;top:${y0}px;width:${w}px;height:${H}px`;
      d.innerHTML = `<svg viewBox="${x0} ${y0} ${w} ${H}">${pol(b, `fill="#fff"`)}${pol([b[0], b[1], t[1], t[0]], `fill="#E3EBF2"`)}${pol([b[0], b[3], t[3], t[0]], `fill="#D6E1EA"`)}${pol([b[3], b[2], t[2], t[3]], `fill="#fff" fill-opacity=".72"`)}${pol([b[1], b[2], t[2], t[1]], `fill="#F1F6F9" fill-opacity=".72"`)}${pol(t, `fill="none" stroke="#6F87A3" stroke-linejoin="round"`)}</svg>`; neuf.append(d);
    }
    salles = l.sort((a, b) => a.ordre - b.ordre).map((q) => q.d); const deja = vues; vues = 0; libre = 0; if (boite && deja) { vues = Math.min(deja, salles.length); salles.slice(0, vues).forEach((d) => d.classList.add("la")); }
    boite?.remove(); boite = neuf; el.append(neuf); void neuf.offsetWidth; el.classList.add("trace"); poser();
  };
  let fin = 0; const mot = scene.parentNode.querySelector("p.patience"), montrer = (on) => { for (const e of [el, mot]) if (e) e.style.display = on ? "" : "none"; };
  const ro = new ResizeObserver(dessiner); ro.observe(scene); guet.observe({ type: "resource", buffered: true });
  return {
    /** Le plan est connu : { rects, salles, couloirs, entree }. */
    plan(p) { if (finie) return; P = p; dessiner(); },
    /** Une étape finie, et ce qu'elle pesait. */
    etape(n) { faites += n; poser(); },
    /** Pendant le fondu, le plan reste sous la scène si sa caméra bouge. */
    suivre(c) { if (boite && C) boite.style.transform = `translate(${(C.x - c.x) * c.k}px,${(C.y - c.y) * c.k}px) scale(${c.k / C.k})`; },
    finir() { if (finie) return; finie = true; ro.disconnect(); guet.disconnect(); fin = setTimeout(() => { montrer(false); scene.parentNode.querySelector("button.patience")?.remove(); boite?.remove(); boite = null; }, 1100); },
    /** La même attente, pour une autre garde : tout est déjà chargé, il ne reste que son hôpital à poser. */
    rouvrir() { clearTimeout(fin); boite?.remove(); boite = P = null; salles = []; vues = 0; faites = 1; finie = false; el.classList.remove("trace"); montrer(true); ro.observe(scene); },
    get finie() { return !boite; },
  };
}
/** Le plan d'un hôpital du jeu. */
export const planDe = (H) => ({
  rects: H.rects, entree: [H.byId.hall.x, H.byId.hall.y], salles: H.mods.map((m) => (m.v ? [m.x, m.y, m.x + 46, m.y + m.w] : [m.x, m.y, m.x + m.w, m.y + 46])).sort((a, b) => a[0] + a[1] - b[0] - b[1]),
  couloirs: [...H.plan.rangs.map((r) => [r.x + 4, r.y + 59, r.f - 4, r.y + 59]), ...H.galeries.map((g) => [g.cx, g.y0 + 4, g.cx, g.y1 - 4])],
});
