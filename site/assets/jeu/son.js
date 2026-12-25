// Les sons du jeu : de vrais enregistrements, libres de droits (art/sons.md dit d'où vient chacun, art/sons.py les prépare). Rien ne se
// télécharge avant que l'on joue ; les fonds (oiseaux, grillons, pluie) seulement s'ils servent.
const V = "?v=70", LIEU = "/assets/sons/", COURTS = ["tap", "go", "non", "pop", "ok", "soigne", "sauve", "devant", "derriere", "annonce", "alarme", "mal", "debut", "fin"], SCENE = ["pompiers", "smur", "ambulance", "porte", "touxF", "touxH", "touxH2", "touxE", "telephone", "bebe"];
export const son = { on: (() => { try { return localStorage.getItem("pouls-son") !== "0"; } catch { return true; } })(), actif: false };
let ctx = null, sortie = null, fond = null; const prets = new Map(), tampons = new Map(), dernier = {}, { min, max, abs, hypot } = Math, borne = (v) => max(0, min(1, v));
// Ce que joue chaque moment : [son, volume, varie] ; varie : de combien de demi-tons la hauteur change d'une fois à l'autre, pour ne pas lasser.
const QUOI = { tap: ["tap", .8, .6], go: ["go", .8, 0], no: ["non", .9, 0], pop: ["pop", .4, 2], ok: ["ok", .7, 0], soigne: ["soigne", .75, 0], sauve: ["sauve", 1, 0], devant: ["devant", .8, 0], derriere: ["derriere", .7, 0], amb: ["annonce", .7, 0], alerte: ["alarme", .8, 0], mal: ["mal", .85, 0], bebe: ["bebe", .6, 0], fin: ["fin", 1, 0], debut: ["debut", .85, 0] };

const ouvrir = () => {
  if (ctx) return true; const C = window.AudioContext || window.webkitAudioContext; if (!C) return false; ctx = new C(); const l = ctx.createDynamicsCompressor(); l.threshold.value = -14; l.ratio.value = 4; l.attack.value = .004; l.release.value = .2; l.connect(ctx.destination);
  sortie = ctx.createGain(); sortie.connect(l); fond = ctx.createGain(); fond.gain.value = 0; fond.connect(sortie); Promise.all(COURTS.map(charger)).then(() => SCENE.forEach(charger)); document.addEventListener("visibilitychange", regler); return true;
};
// L'onglet caché ou le son coupé : tout s'arrête, rien ne se rattrape au retour.
const regler = () => { if (ctx) (son.on && !document.hidden ? ctx.resume() : ctx.suspend())?.catch?.(() => {}); };
const charger = (n) => { let p = prets.get(n); if (!p) prets.set(n, (p = fetch(LIEU + n + ".mp3" + V).then((r) => { if (!r.ok) throw new Error(n); return r.arrayBuffer(); }).then((b) => new Promise((ok, non) => ctx.decodeAudioData(b, ok, non))).then((t) => { tampons.set(n, t); return t; }).catch(() => null))); return p; };
const lancer = (t, vol, cote = 0, ton = 0, vers = sortie) => {
  const s = ctx.createBufferSource(), g = ctx.createGain(); s.buffer = t; s.playbackRate.value = 2 ** (ton / 12); g.gain.value = vol; s.connect(g); if (cote && ctx.createStereoPanner) { const p = ctx.createStereoPanner(); p.pan.value = max(-.8, min(.8, cote)); g.connect(p).connect(vers); } else g.connect(vers); s.start(); return s;
};
/** Un son, tout de suite ; s'il n'est pas encore arrivé, un quart de seconde de retard passe (deux secondes pour une sirène), au-delà on se tait. */
const emettre = (n, vol, cote, ton, tard = 250) => { const t = tampons.get(n); if (t) return lancer(t, vol, cote, ton); const t0 = performance.now(); charger(n).then((t) => { if (t && son.on && performance.now() - t0 < tard) lancer(t, vol, cote, ton); }); };
export const jouer = (k) => {
  if (!son.on || !son.actif || !QUOI[k]) return; try { if (!ouvrir()) return; if (ctx.state !== "running") regler(); const t = performance.now(); if (t - (dernier[k] ?? -1e9) < 140) return; dernier[k] = t; const [n, v, d] = QUOI[k]; emettre(n, v, 0, d * (Math.random() * 2 - 1)); } catch {}
};
/** Une vibration, là où le téléphone le permet ; coupée avec le son. */
export const vibrer = (m) => { if (son.on && son.actif) try { navigator.vibrate?.(m); } catch {} };
export const basculer = () => { son.on = !son.on; try { localStorage.setItem("pouls-son", son.on ? "1" : "0"); } catch {} regler(); if (son.on) jouer("tap"); return son.on; };

/* ---------- Ce que l'on entend de l'hôpital ----------
   De loin, la rue, les oiseaux ou les grillons ; de près, les voix du couloir, la salle d'attente, le brancard qui passe. Chaque bruit part de
   ce que l'on voit, d'où on le voit : la porte qui s'ouvre, celui qui tousse, le camion qui arrive. */
const FONDU = 2.5, boucles = new Map();
/** Une boucle sans couture : la fin se fond dans le début. vol : où l'on veut son volume ; à zéro depuis un moment, elle s'arrête. */
const boucle = (n, vol, cote = 0, ton = 0) => {
  let b = boucles.get(n); if (!b) { if (vol < .01) return; boucles.set(n, (b = { g: ctx.createGain(), p: ctx.createStereoPanner?.(), l: [], suite: 0, muet: 0 })); b.g.gain.value = 0; b.p ? b.g.connect(b.p).connect(fond) : b.g.connect(fond); charger(n); }
  const now = ctx.currentTime; b.g.gain.setTargetAtTime(vol, now, .35); b.p?.pan.setTargetAtTime(max(-.95, min(.95, cote)), now, .2); b.muet = vol < .01 ? b.muet || now : 0; const t = tampons.get(n); if (!t) return;
  if (b.muet && now - b.muet > 3) { for (const s of b.l) try { s.stop(); } catch {} b.l = []; b.suite = 0; return; } if (b.muet) return;
  const F = min(FONDU, t.duration / 4); for (const s of b.l) s.playbackRate.setTargetAtTime(2 ** (ton / 12), now, .3); if (now < b.suite - .5) return;
  const t0 = max(now + .02, b.suite), un = !b.suite, d0 = un ? Math.random() * (t.duration - 2 * F - 1) : 0, d = t.duration - d0, s = ctx.createBufferSource(), g = ctx.createGain(), N = 24, c = (f) => Float32Array.from({ length: N }, (_, i) => f(i / (N - 1) * Math.PI / 2));
  s.buffer = t; s.playbackRate.value = 1; g.gain.setValueAtTime(0, t0); g.gain.setValueCurveAtTime(c(Math.sin), t0, F); g.gain.setValueCurveAtTime(c(Math.cos), t0 + d - F, F); s.connect(g).connect(b.g); s.start(t0, d0); b.l.push(s); s.onended = () => { b.l = b.l.filter((q) => q !== s); }; b.suite = t0 + d - F;
};
let S0 = null, ouvert = new WeakMap(), touxT = 0, porteT = 0, telT = 20, sirenes = new Set(), fouleT = 0, monde = 0;
/** Dix fois par seconde. q : { S, H, vue, x, y, k (le zoom), W, Hh, ecran(x, y), heure, pluie, neige, vif (la garde avance), joue } */
export const ecouter = (q) => {
  if (!ctx || !son.on || ctx.state !== "running") return; const t = ctx.currentTime, { S, H, vue } = q; fond.gain.setTargetAtTime(q.joue ? (q.vif ? 1 : .35) : 0, t, .4); if (!q.joue) { for (const n of boucles.keys()) boucle(n, 0); return; }
  if (S !== S0) { S0 = S; ouvert = new WeakMap(); sirenes = new Set(); telT = t + 12 + 20 * Math.random(); }
  // De près, on entend le dedans ; de loin, le dehors. pres : 0, toute la ville ; 1, un lit.
  const pres = borne((q.k - 1.3) / 4), dedans = H.rects.some((r) => q.x > r[0] && q.x < r[2] && q.y > r[1] && q.y < r[3]) ? 1 : 0, ou = (x, y) => { const [u, v] = q.ecran(x, y); return [2 * u / q.W - 1, 2 * v / q.Hh - 1]; };
  /** Le volume d'un bruit posé en (x, y), et de quel côté : plein au milieu de l'écran, nul un peu au-delà du bord. loin : ce que l'on en entend de très haut. */
  const place = (x, y, loin = 0) => { const [u, v] = ou(x, y), d = hypot(u, v); return [borne(1.5 - d) * (loin + (1 - loin) * pres), .6 * u]; };
  if (t > fouleT) { const h = H.byId.hall; fouleT = t + .5; monde = vue.all.reduce((n, a) => n + (a.tx > h.x && a.tx < h.x + h.w && a.ty > h.y && a.ty < h.y + 72 && a.al > .5 ? 1 : 0), 0); }
  const hall = H.byId.hall, [vh, ch] = place(hall.x + 60, hall.y + 30, .25), nuit = q.heure < 6.5 || q.heure > 20.8, sec = 1 - .75 * max(q.pluie, .8 * q.neige), dehors = .34 * (1 - pres) + .16 * (1 - dedans) + .04; let soins = 0, cs = 0; if (pres > .1) for (const m of H.mods) if (/^(urg|dechoc|rea|cardio|uhcd)/.test(m.sorte)) { const [v, c] = place(m.x + m.X / 2, m.y + m.Y / 2); if (v > soins) { soins = v; cs = c; } }
  boucle("calme", .12 + .5 * pres * (dedans ? 1 : .4)); boucle("foule", .55 * vh * borne(monde / 28), ch); boucle("soins", .55 * soins, cs); boucle("jour", nuit ? 0 : dehors * sec); boucle("nuit", nuit ? dehors * sec : 0); boucle("pluie", q.pluie ? .15 + dehors : 0);
  // Ce qui roule : le brancard le plus proche. En pause, plus rien ne bouge.
  let r = 0, cr = 0; if (q.vif) for (const C of vue.carts.values()) if (C.x != null && !C.wheel && C.v > 2 && C.al > .5) { const [v, c] = place(C.x, C.y), w = v * min(1, C.v / 16); if (w > r) { r = w; cr = c; } } boucle("roues", .5 * r, cr);
  const h = q.vif && vue.helico.vol, om = vue.helico.om; if (h) { const [u, v] = ou(h[0], h[1]); boucle("helico", .55 * om * borne(1.25 - .3 * hypot(u, v)) * (.55 + .45 * pres), max(-.8, min(.8, .5 * u)), -2 * borne(h[2] / 200)); } else boucle("helico", 0); if (!q.vif) return;
  for (const v of vue.vehs) if (!sirenes.has(v) && v.avance && v.vel > 6 && !v.fini && S.now < v.t0) { sirenes.add(v); const [, c] = place(v.x, v.y, 1); emettre(v.siren ? (v.model === "smur" ? "smur" : "pompiers") : "ambulance", v.siren ? .3 + .25 * pres : .35, c, 0, 2000); }
  if (t > touxT && pres > .15) for (const a of vue.all) if (a.act?.cough > .9 && a.al > .5) { const [v, c] = place(a.x, a.y), i = a.p?.info; if (v < .15) continue; touxT = t + 2.5; const age = i?.age ?? 40; emettre(age < 13 ? "touxE" : (i ? i.f : a.seed % 1 < .5) ? "touxF" : a.seed % 1 < .5 ? "touxH" : "touxH2", .6 * v, c, 1.2 * (Math.random() - .5)); break; }
  for (const d of H.doors) { const av = ouvert.get(d) ?? d.o; ouvert.set(d, d.o); if (av < .05 && d.o >= .05 && t > porteT && pres > .3) { const [v, c] = place(d.x, d.y); if (v > .35) { porteT = t + 1.6; emettre("porte", .32 * v, c, 1.5 * (Math.random() - .5)); } } }
  if (t > telT) { telT = t + 35 + 50 * Math.random(); if (vh > .3) emettre("telephone", .4 * vh, ch, 0); }
};
