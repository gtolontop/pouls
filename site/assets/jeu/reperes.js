// Ce que l'on dessine par-dessus la scène : les bulles des tâches, les noms des salles, ce que les gens disent, les trajets.
import { trace, METIER, GRAV } from "./icones.js";
import { FL, floorZ } from "./hopital.js";
import { LIMITE, gravVue } from "./moteur.js";

// Avant le tri, personne ne connaît la gravité : la pastille est grise.
const GRIS = "#9AA5B1", PI = Math.PI, sin = Math.sin, INK = "#0A1628", ease = (u) => 1 - (1 - Math.min(1, u)) ** 3;
/** Où flotte la bulle d'une tâche, dans le monde. */
export const anchor = (vue, T) => { if (T.p) { const a = vue.actorOf(T.p); return a && a.tx != null ? [a.body.hx ?? a.x, a.body.hy ?? a.y, a.body.hz ?? 14] : null; } if (T.spill) return [T.spill.x, T.spill.y, FL + 3]; const q = T.place, [x, y] = q.bed || q.sit; return [x, y, FL + 11]; };

export const createReperes = (g2) => {
  const hits = []; let W = 0, H = 0, t = 0, tv = 0, bulles = [], dite = [], mots = [];
  const pill = (x, y, w, h, r) => { g2.beginPath(); g2.roundRect(x, y, w, h, r); };
  const icon = (k, x, y, s, col, lw = 2) => { g2.save(); g2.translate(x - s / 2, y - s / 2); g2.scale(s / 24, s / 24); g2.strokeStyle = col; g2.lineWidth = lw; g2.lineCap = g2.lineJoin = "round"; for (const p of trace(k)) g2.stroke(p); g2.restore(); };
  // Une goutte : la bulle ronde et sa pointe vers la tête.
  const drop = (x, y, r) => { g2.beginPath(); g2.arc(x, y, r, PI * .68, PI * .32); g2.lineTo(x, y + r * 1.48); g2.closePath(); };
  // Une parole. Si une autre est déjà là, la plus récente monte d'un cran ; elle ne disparaît que si même là-haut il n'y a pas la place.
  const speech = (a, x, y, k, v) => {
    const b = a.bubble, u = tv < b.until ? Math.min(1, (b.until - tv) / .25) : 0, P = v.jeu ? v.pad : [2, 0, 0, 0]; if (u <= 0 || x < P[3] - 8 || x > W - P[1] + 8 || y < P[0] - 4 || y > H - P[2] + 14) return; b.a = Math.min(1, (b.a || 0) + .1);
    const px = Math.max(v.court ? 12 : 11.5, Math.min(14, 8.5 + k * .8)), s = v.calme ? 1 : .75 + .25 * ease(b.a); g2.font = `600 ${px}px Inter,sans-serif`; const w = g2.measureText(b.text).width + 16, h = px + 11, bx = Math.max(P[3] + 4, Math.min(W - P[1] - w - 4, x - w / 2)), pris = (z) => dite.some((q) => Math.abs(q[0] - bx - w / 2) < (q[1] + w) / 2 + 3 && Math.abs(q[2] - z) < h + 3);
    let by = Math.max(P[0] + 3, y - h - 9); if (pris(by)) by -= h + 5; if (by < P[0] + 3 || pris(by) || v.murs?.some((m) => bx < m[2] && bx + w > m[0] && by < m[3] && by + h > m[1])) return;
    dite.push([bx + w / 2, w, by]); g2.save(); g2.globalAlpha = b.a * u; g2.translate(x, y); g2.scale(s, s); g2.translate(-x, -y); g2.fillStyle = b.kind === "bad" ? "#EF4444" : b.kind === "good" ? "#16A34A" : "#fff"; g2.strokeStyle = b.kind ? "#fff" : INK; g2.lineWidth = 1.5; bulles.push({ x: bx + w / 2, y: by + h / 2, w: w / 2, h: h / 2 });
    const xp = Math.max(bx + 12, Math.min(bx + w - 12, x)), bas = Math.max(by + h + 6, y - 3); pill(bx, by, w, h, h / 2); g2.fill(); g2.stroke(); g2.beginPath(); g2.moveTo(xp - 4, by + h - .5); g2.lineTo(x, bas); g2.lineTo(xp + 4, by + h - .5); g2.fill(); if (bas > by + h + 8) { g2.lineWidth = 1; g2.stroke(); } g2.fillStyle = b.kind ? "#fff" : INK; g2.textAlign = "center"; g2.textBaseline = "middle"; g2.fillText(b.text, bx + w / 2, by + h / 2 + .5); g2.restore(); g2.globalAlpha = 1;
  };
  /** v : { W, H, d, k, S, vue, toScreen, sel, hov, jeu, pad, court } : court, un téléphone couché */
  const draw = (v) => {
    ({ W, H } = v); const { S, vue, k, toScreen, sel, hov, jeu } = v; t = performance.now() / 1000; tv = vue.tr; hits.length = 0; g2.setTransform(v.d, 0, 0, v.d, 0, 0); g2.clearRect(0, 0, W, H); if (!vue.built) return; g2.lineJoin = "round"; g2.textAlign = "center"; g2.textBaseline = "middle"; const selS = sel?.staff ? sel : null, selT = sel?.sig ? sel : null, selP = sel?.pt ? sel : null;
    // Le sommeil passe sous les enseignes : un « z » ne brouille plus un nom.
    for (const a of vue.all) { const b = a.body; if (!a.sleeping || k <= 1.7 || a.off || a.al <= .3 || b.hx == null) continue; const [x, y] = toScreen(b.hx, b.hy, b.hz); g2.font = `700 ${7 + k * 1.3}px "Space Grotesk",sans-serif`; g2.fillStyle = "#5B7FD6"; g2.strokeStyle = "#fff"; g2.lineWidth = 3; for (let i = 0; i < 3; i++) { const u = (tv * .4 + i / 3 + a.seed) % 1; g2.globalAlpha = sin(PI * u) * .9; const X = x + 5 + 9 * u, Y = y - 2 - 20 * u; g2.strokeText("z", X, Y); g2.fillText("z", X, Y); } g2.globalAlpha = 1; }
    // Les enseignes : au-dessus du mur du fond, discrètes.
    const fs = Math.max(8.5, Math.min(12.5, 5 + k * 1.5)); if (k > 1.55) { g2.font = `700 ${fs}px "Space Grotesk",sans-serif`; try { g2.letterSpacing = ".04em"; } catch {} for (const l of S.H.labels) { const [x, y] = toScreen(l.x, l.y, FL + 10); if (x < -80 || x > W + 80 || y < -12 || y > H + 12 || (jeu === true && (y > H - v.pad[2] || y < v.pad[0] - 6))) continue; const dn = S.down[l.mod.id] > S.now, s = l.text + (dn ? (/^urg/.test(l.mod.sorte) ? " : on aère" : " en panne") : ""), w = g2.measureText(s).width + 12; l.a = (l.a ?? 1) + ((bulles.some((b) => Math.abs(b.x - x) < b.w + w / 2 - 2 && Math.abs(b.y - y) < b.h + fs * .8 - 1) ? 0 : 1) - (l.a ?? 1)) * .2; if (l.a < .04) continue; g2.globalAlpha = l.a; g2.fillStyle = dn ? "#EF4444" : l.col; pill(x - w / 2, y - fs * .8, w, fs * 1.6, 3); g2.fill(); g2.fillStyle = "#fff"; g2.fillText(s, x, y + .5); } g2.globalAlpha = 1; try { g2.letterSpacing = "0px"; } catch {} } bulles = []; dite = [];
    // Le trajet de celui que l'on a choisi, et un anneau à ses pieds.
    const ring = (a, col) => { if (!a) return; const [x, y] = toScreen(a.x, a.y, floorZ(a.x, a.y)); g2.strokeStyle = col; g2.lineWidth = 2.5; g2.beginPath(); g2.ellipse(x, y, 4.8 * k, 2.8 * k, 0, 0, 7); g2.stroke(); };
    if (selS) { const m = selS.mv || selS.pushing?.mv, a = vue.actorOf(selS); if (m?.path && a) { const P = m.path, d0 = P.len * Math.min(1, (S.now - m.t0) / (m.t1 - m.t0 || 1)); g2.strokeStyle = METIER[selS.role].c; g2.lineWidth = 3; g2.lineCap = "round"; g2.setLineDash([1, 8]); g2.lineDashOffset = -t * 22; g2.beginPath(); g2.moveTo(...toScreen(a.x, a.y, FL)); for (let i = 0; i < P.p.length; i++) if (P.c[i] > d0) g2.lineTo(...toScreen(P.p[i][0], P.p[i][1], FL)); g2.stroke(); g2.setLineDash([]); } }
    ring(selS && vue.actorOf(selS), INK); ring(selP && vue.actorOf(selP), INK); if (hov && !hov.sig && hov !== sel) ring(vue.actorOf(hov), "rgba(10,22,40,.4)");
    if (selT && jeu) for (const s of S.staff) if (s.role === selT.role) ring(vue.actorOf(s), METIER[s.role].c === "#0A1628" ? "#22D3EE" : METIER[s.role].c);
    // Les gens : la gravité de ceux qui attendent sans qu'on puisse rien faire, le sommeil, les paroles.
    const busy = new Map(); if (jeu !== "nu") for (const T of S.open) if (T.p) { const l = busy.get(T.p) || []; l.push(T); busy.set(T.p, l); }
    // Les tâches, chacune à sa place. pressé : la sélection, puis ce qui engage la vie, puis la gravité, puis le temps d'attente déjà mangé.
    const lot = []; if (jeu !== "nu") for (const T of S.open) {
      if (S.garde.seul.includes(T.role) && jeu && T.state !== "doing") continue; const q = anchor(vue, T); if (!q) continue; const mates = T.p ? busy.get(T.p) : [T], n = mates.length, i = mates.indexOf(T), M = METIER[T.role], doing = T.state === "doing", took = !!T.by, grav = T.p ? gravVue(T.p) : 0, vital = grav === 4 || T.hurry, R0 = Math.max(11, Math.min(19, 7 + k * 3)) * (jeu ? 1 : .8), hot = T === hov || T === sel; T.v0 ??= t; const inn = ease((t - T.v0) / .35);
      let r = R0 * (doing ? .62 : took ? .78 : 1) * (hot ? 1.14 : 1), [x, y] = toScreen(...q); x += (i - (n - 1) / 2) * R0 * 1.9; y -= r * 1.6 + 5; const pd = v.pad, out = !!jeu && !took && (x < pd[3] || x > W - pd[1] || y < pd[0] || y > H - pd[2]); if (out) r = Math.max(R0, 15);
      lot.push({ T, out, vx: x, vy: y, grav, x, y, r, R0, M, doing, took, vital, hot, inn, L: [T], rang: hot ? 9 : vital ? 5 : took || doing ? 0 : 2, presse: (hot || v.cible === T ? 1e4 : 0) + (vital ? 1e3 : 0) + (selS && T.role === selS.role ? 500 : 0) + (grav || (T.p ? 1.6 : .5)) * 10 + Math.min(9, 5 * (S.now - T.t0) / (LIMITE[grav] || 30)) });
    }
    lot.sort((a, b) => b.presse - a.presse || a.T.id - b.T.id); const joint = (a, b) => { a.L.push(...b.L); b.mort = 1; };
    // Dans la foule, vu de loin : des tâches libres de même sorte qui se marcheraient dessus n'en font qu'une, au-dessus de la plus pressée.
    // Ce qui engage la vie garde toujours sa propre bulle.
    if (jeu) for (const [i, a] of lot.entries()) if (!a.mort && !a.out && !a.took && a.x > -40 && a.x < W + 40 && a.y > -40 && a.y < H + 40) for (let j = i + 1; j < lot.length; j++) { const b = lot[j]; if (!b.mort && !b.out && !b.took && !b.vital && !b.hot && b.T !== v.cible && b.T.kind === a.T.kind && b.T.p !== a.T.p && Math.hypot(a.vx - b.vx, a.vy - b.vy) < (a.R0 + b.R0) * .95) joint(a, b); }
    // Hors de l'écran, une bulle se range au bord, sur un rail qui fait le tour ; p : sa place sur le rail. Même côté, même sorte : une seule, avec
    // leur nombre. Les plus pressées se placent d'abord ; les suivantes glissent jusqu'à une place libre, loin des panneaux (v.murs) ; s'il
    // n'y en a pas tout près, elles rejoignent une voisine. Ce qui engage la vie va jusqu'à trouver une place.
    { const pd = v.pad, R = Math.max(15, Math.max(11, Math.min(19, 7 + k * 3))), m = R + 7, x0 = pd[3] + m, y0 = pd[0] + m, w = Math.max(1, W - pd[1] - m - x0), h = Math.max(1, H - pd[2] - m - y0), P = 2 * (w + h), pas = Math.max(44, 2 * R + 10), mis = [];
      const ou = (p) => { p = (p % P + P) % P; return p < w ? [x0 + p, y0] : p < w + h ? [x0 + w, y0 + p - w] : p < 2 * w + h ? [x0 + 2 * w + h - p, y0 + h] : [x0, y0 + P - p]; }, loin = (a, b) => { const d = Math.abs(a - b) % P; return Math.min(d, P - d); };
      const rail = (x, y) => { const X = Math.max(0, Math.min(w, x - x0)), Y = Math.max(0, Math.min(h, y - y0)), l = [[Y, X], [w - X, w + Y], [h - Y, 2 * w + h - X], [X, P - Y]]; return l.sort((a, b) => a[0] - b[0])[0][1]; };
      const libre = (p) => { const [x, y] = ou(p); return !mis.some((q) => Math.hypot(q.x - x, q.y - y) < pas) && !(v.murs || []).some(([a, b, c, d]) => x > a - R - 6 && x < c + R + 6 && y > b - R - 6 && y < d + R + 6); };
      for (const q of lot) { if (!q.out || q.mort) continue; const p = rail(q.vx, q.vy), meme = mis.find((a) => a.T.kind === q.T.kind && loin(a.p0, p) < 2.5 * pas); if (meme && !q.hot && q.T !== v.cible) { joint(meme, q); continue; }
        let ici = null; for (let e = 0, max = q.vital || !mis.length ? P / 2 : 2.5 * pas; e <= max && ici == null; e += 3) ici = libre(p + e) ? p + e : libre(p - e) ? p - e : null;
        if (ici == null && mis.length) { const l = [...mis].sort((a, b) => (a.T.role !== q.T.role) - (b.T.role !== q.T.role) || loin(a.p0, p) - loin(b.p0, p)), a = l.find((a) => loin(a.p0, p) < 5 * pas) || l.sort((a, b) => loin(a.p0, p) - loin(b.p0, p))[0]; joint(a, q); continue; }
        q.p0 = p; [q.x, q.y] = ou(ici ?? p); mis.push(q); } }
    for (let i = lot.length; i--;) if (lot[i].mort) lot.splice(i, 1);
    // Deux bulles ne se recouvrent pas : la moins pressante se pousse ; celles du bord ne bougent plus.
    for (let e = 0; e < 14; e++) { let n = 0; for (let i = 0; i < lot.length; i++) for (let j = i + 1; j < lot.length; j++) {
      const a = lot[i], b = lot[j]; if (a.out && b.out) continue; const m = (a.r + b.r) * 1.06 + (a.L.length > 1 || b.L.length > 1 ? 4 : 0), dx = b.x - a.x || .5, dy = b.y - a.y; if (Math.abs(dx) > m || Math.abs(dy) > m) continue;
      const d = Math.hypot(dx, dy) || 1; if (d >= m) continue; n++; const c = a.out ? 0 : b.out ? 1 : a.rang > b.rang ? 0 : a.rang < b.rang ? 1 : .5, s = m - d; a.x -= dx / d * s * c; a.y -= dy / d * s * c; b.x += dx / d * s * (1 - c); b.y += dy / d * s * (1 - c);
    } if (!n) break; }
    const tetes = new Set(lot.map((q) => q.T.p)), range = new Set(lot.flatMap((q) => q.L.filter((T) => T.p && !tetes.has(T.p)).map((T) => T.p)));      // range : ceux que leur bulle a quittés pour un groupe ; ils gardent leur point de gravité
    const dits = [], list = vue.all.filter((a) => (a.p || a.bubble) && !a.off && a.al > .3).sort((a, b) => a.x + a.y - b.x - b.y);
    for (const a of list) {
      const b = a.body; if (b.hx == null) continue; const [x, y] = toScreen(b.hx, b.hy, b.hz), p = a.p;
      if (p && p.on_ && p.grav && (!busy.has(p) || range.has(p)) && !p.done) { const r = Math.max(2.6, Math.min(5.5, 1.1 * k)), f = p.act ? .55 : 1; g2.globalAlpha = a.al * f; g2.fillStyle = GRAV[gravVue(p)] || GRIS; g2.strokeStyle = "#fff"; g2.lineWidth = 1.6; g2.beginPath(); g2.arc(x, y - r - 4, r, 0, 7); g2.stroke(); g2.fill(); g2.globalAlpha = 1; }
      if (a.bubble && a.bubble.until > tv && (k > (v.court ? 1.5 : 1.9) || a.bubble.kind)) dits.push([a, x, y - (tetes.has(p) ? 8 + 3.1 * Math.max(11, Math.min(19, 7 + k * 3)) : 6)]);
    }
    for (const { T, out, vx, vy, grav, x: x0, y: y0, r, R0, M, doing, took, vital, hot, inn, L } of lot.sort((a, b) => a.rang - b.rang)) {
      let x = x0, y = y0; if (!took && !doing && !out) y -= 1.6 * Math.abs(sin(t * 2.4 + T.id)) * (vital ? 2.4 : 1);
      // Une flèche dit de quel côté est la tâche.
      const ang = out ? Math.atan2(vy - y, vx - x) : 0; if (!out && (x < -40 || x > W + 40 || y < -40 || y > H + 40)) continue;
      const dim = (selS && T.role !== selS.role) || (selT && selT !== T) || (selS && took) ? .42 : v.cible && v.cible !== T ? .25 : 1, wait = S.now - T.t0, lim = LIMITE[grav] || 30; g2.globalAlpha = dim * inn; g2.save(); g2.translate(x, y); g2.scale(.6 + .4 * inn, .6 + .4 * inn);
      if (v.cible === T && !out && !took) for (const z of [0, .5]) { const u = (t * .8 + z) % 1; g2.globalAlpha = 1 - u; g2.strokeStyle = "#22D3EE"; g2.lineWidth = 4; g2.beginPath(); g2.arc(0, 0, r * (1.1 + 1.3 * u), 0, 7); g2.stroke(); g2.globalAlpha = dim * inn; }
      if (vital && !doing) { const u = (t * 1.3) % 1; g2.fillStyle = `rgba(239,68,68,${.35 * (1 - u)})`; g2.beginPath(); g2.arc(0, 0, r * (1 + .9 * u), 0, 7); g2.fill(); }
      const full = !took && !doing; g2.fillStyle = full ? M.c : "#fff"; g2.strokeStyle = full ? "#fff" : M.c; g2.lineWidth = full ? 2.5 : 1.6; if (out) { g2.beginPath(); g2.arc(0, 0, r, 0, 7); g2.moveTo(Math.cos(ang) * (r + 7), Math.sin(ang) * (r + 7)); g2.lineTo(Math.cos(ang + .5) * (r + 1), Math.sin(ang + .5) * (r + 1)); g2.lineTo(Math.cos(ang - .5) * (r + 1), Math.sin(ang - .5) * (r + 1)); g2.closePath(); } else drop(0, 0, r); if (full) { g2.stroke(); g2.fill(); } else { g2.fill(); g2.stroke(); }
      if (full && jeu) { const f = Math.min(1, wait / lim); g2.strokeStyle = f > .75 ? "#EF4444" : f > .45 ? "#FB923C" : M.t === "#fff" ? "rgba(255,255,255,.85)" : "rgba(10,22,40,.7)"; g2.lineWidth = 2.4; g2.beginPath(); g2.arc(0, 0, r - 2.6, -PI / 2, -PI / 2 + 2 * PI * f); g2.stroke(); }
      if (doing) { const f = Math.min(1, (S.now - T.t1) / (T.dur || T.est || 1)); g2.strokeStyle = M.c; g2.lineWidth = 2.6; g2.beginPath(); g2.arc(0, 0, r + 2.6, -PI / 2, -PI / 2 + 2 * PI * f); g2.stroke(); }
      icon(T.kind, 0, 0, r * 1.12, full ? M.t : M.c === "#FFCB47" ? "#B88700" : M.c, 2.3); if (T.p && (grav > 1 || !grav) && full) { g2.fillStyle = GRAV[grav] || GRIS; g2.strokeStyle = "#fff"; g2.lineWidth = 1.5; g2.beginPath(); g2.arc(r * .76, -r * .76, r * .3, 0, 7); g2.stroke(); g2.fill(); }
      // Leur nombre, quand une bulle parle pour plusieurs : sous elle, à droite ; rouge si une autre vie est en jeu dans le groupe.
      if (L.length > 1) { const s = String(L.length), mal = L.some((o) => o !== T && (o.hurry || (o.p && gravVue(o.p) === 4))), u = 8, w = 2 * u + (s.length - 1) * 6; g2.fillStyle = mal ? "#EF4444" : INK; g2.strokeStyle = "#fff"; g2.lineWidth = 1.5; pill(r * .72 - u, r * .72 - u, w, 2 * u, u); g2.fill(); g2.stroke(); g2.font = '700 11px "Space Grotesk",sans-serif'; g2.fillStyle = "#fff"; g2.fillText(s, r * .72 - u + w / 2, r * .72 + .5); }
      g2.restore(); g2.globalAlpha = 1; bulles.push({ x, y, w: r, h: r }); hits.push({ T, x, y, y0, L, out, r: Math.max(r + 5, 21) });
    }
    for (const [a, x, y] of dits.sort((a, b) => a[0].bubble.t0 - b[0].bubble.t0)) speech(a, x, y, k, v);
    for (const q of v.traits || []) { const e = t - q.t; lien(v, q.s, q.T, ease(e / (q.c ? .3 : .55)), e < (q.c ? .45 : 1.1) ? 1 : Math.max(0, 1 - (e - (q.c ? .45 : 1.1)) / .5), q.c || "#0891B2"); }
    mots = []; for (const q of v.effets || []) effet(q, t - q.t, toScreen(...q.o), Math.max(11, Math.min(19, 7 + k * 3)), v.calme, v.pad);
    if (v.duel?.T) { const { T, s, v: autre } = v.duel, u = ease(((t - (v.duel.t ??= t)) - .6) / .9); if (u > 0) { if (autre) lien(v, autre, T, u, 1, INK, "Vous : " + autre.nom.split(" ")[0], true); lien(v, s, T, u, 1, "#0891B2", "Pouls : " + s.nom.split(" ")[0]); } }
  };
  // Ce qui vient de réussir ou de rater, là où c'est arrivé : une onde, des éclats, et un mot quand un patient est en jeu.
  const effet = (q, e, [x, y], R, calme, pd) => {
    if (e < 0) return; const u = Math.min(1, e / .6), f = 1 - u, fort = q.mot ? 1.7 : 1; y -= R * 1.6 + 5; g2.save(); g2.lineCap = "round";
    if (!calme && f > 0) {
      g2.globalAlpha = f; g2.strokeStyle = q.c; g2.lineWidth = 1 + 4 * f; g2.beginPath(); g2.arc(x, y, R * (.7 + 1.5 * fort * ease(u)), 0, 7); g2.stroke();
      if (!q.mal) for (let i = 0; i < 8; i++) { const a = i / 8 * 2 * PI + q.a, d0 = R * (1 + 1.3 * fort * ease(u)), d1 = d0 + R * .6 * f; g2.strokeStyle = i % 2 ? q.c : "#FFCB47"; g2.lineWidth = 3; g2.beginPath(); g2.moveTo(x + Math.cos(a) * d0, y + Math.sin(a) * d0); g2.lineTo(x + Math.cos(a) * d1, y + Math.sin(a) * d1); g2.stroke(); }
    }
    if (!q.mot) { const s = calme ? 1 : 1 + .35 * sin(PI * Math.min(1, e / .28)); g2.globalAlpha = e < .5 ? 1 : Math.max(0, 1 - (e - .5) / .3); g2.fillStyle = q.c; g2.strokeStyle = "#fff"; g2.lineWidth = 2; g2.beginPath(); g2.arc(x, y, R * .7 * s, 0, 7); g2.fill(); g2.stroke(); icon("coche", x, y, R * s, "#fff", 3.4); }
    else { const s = calme ? 1 : .6 + .4 * ease(e / .18) + .12 * sin(PI * Math.min(1, e / .3)); g2.globalAlpha = Math.min(1, e / .1) * (e < 1.7 ? 1 : Math.max(0, 1 - (e - 1.7) / .4)); g2.font = '700 15px "Space Grotesk",sans-serif'; const w = g2.measureText(q.mot).width + 44, X = Math.max(pd[3] + w / 2 + 6, Math.min(W - pd[1] - w / 2 - 6, x)); let Y = Math.max(pd[0] + 60, Math.min(H - pd[2] - 66, y - R - 10 - (calme ? 0 : 16 * ease(e / 1.4)))); for (const [cx, wd, by] of dite) if (Math.abs(cx - X) < (wd + w) / 2 + 4 && Math.abs(by + 12 - Y) < 30) Y = Math.max(pd[0] + 18, by - 19); for (const m of mots) if (Math.abs(m[0] - X) < (m[2] + w) / 2 + 4 && Math.abs(m[1] - Y) < 34) Y = m[1] + 34; mots.push([X, Y, w]); g2.translate(X, Y); g2.scale(s, s); g2.fillStyle = q.c; g2.fillRect(-w / 2, -15, w, 30); icon(q.mal ? "x" : "coche", -w / 2 + 18, 0, 16, "#fff", 3); g2.fillStyle = "#fff"; g2.textAlign = "left"; g2.textBaseline = "middle"; g2.fillText(q.mot, -w / 2 + 32, .5); }
    g2.restore();
  };
  // Un ordre de Pouls : un trait qui part du soignant et rejoint la tâche. En arrêt sur image, il reste, avec un nom.
  const lien = (v, s, T, u, f, col, nom, bas) => {
    const a = v.vue.actorOf(s), q = T.state === "gone" || T.state === "done" ? null : anchor(v.vue, T); if (!a || a.tx == null || !q) return; const [x0, y0] = v.toScreen(a.body.hx ?? a.x, a.body.hy ?? a.y, a.body.hz ?? 14), [x1, y1] = v.toScreen(...q), cx = (x0 + x1) / 2, cy = Math.min(y0, y1) - 24 - Math.hypot(x1 - x0, y1 - y0) * (bas ? .06 : .2), P = (z) => [(1 - z) ** 2 * x0 + 2 * z * (1 - z) * cx + z * z * x1, (1 - z) ** 2 * y0 + 2 * z * (1 - z) * cy + z * z * y1];
    g2.globalAlpha = f; g2.lineCap = "round"; for (const [w, c] of [[6, "#fff"], [3, col]]) { g2.strokeStyle = c; g2.lineWidth = w; g2.beginPath(); g2.moveTo(x0, y0); for (let i = 1; i <= 24; i++) g2.lineTo(...P(u * i / 24)); g2.stroke(); } const [x, y] = P(u); g2.fillStyle = col; g2.strokeStyle = "#fff"; g2.lineWidth = 2; g2.beginPath(); g2.arc(x, y, 5, 0, 7); g2.fill(); g2.stroke();
    if (nom) { g2.font = "600 13px Inter,sans-serif"; g2.textAlign = "center"; g2.textBaseline = "middle"; const w = g2.measureText(nom).width + 18, X = Math.max(w / 2 + 8, Math.min(W - w / 2 - 8, x0)), Y = Math.max(74, y0 - 20); g2.fillStyle = col; g2.fillRect(X - w / 2, Y - 13, w, 26); g2.fillStyle = "#fff"; g2.fillText(nom, X, Y + .5); bulles.push({ x: X, y: Y, w: w / 2, h: 13 }); } g2.globalAlpha = 1;
  };
  return { draw, at: (x, y) => { let b = null; for (const h of hits) { const d = Math.hypot(h.x - x, h.y - y); if (d < h.r && (!b || d < b.d)) b = { d, T: h.T, x: h.x, y: h.y, n: h.L.length, out: h.out }; } return b; }, where: (T) => hits.find((h) => h.L.includes(T)), hits };
};
