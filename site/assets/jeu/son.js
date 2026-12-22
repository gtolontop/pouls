// Les sons du jeu, fabriqués par le navigateur : quelques notes douces, jamais deux fois la même en même temps.
let ctx = null, out = null, last = {}; export const son = { on: (() => { try { return localStorage.getItem("pouls-son") !== "0"; } catch { return true; } })(), actif: false };
const note = (f, t0, d, g = .05, type = "sine", f2 = f) => { const o = ctx.createOscillator(), a = ctx.createGain(); o.type = type; o.frequency.setValueAtTime(f, t0); o.frequency.exponentialRampToValueAtTime(f2, t0 + d); a.gain.setValueAtTime(0, t0); a.gain.linearRampToValueAtTime(g, t0 + .012); a.gain.exponentialRampToValueAtTime(.0001, t0 + d); o.connect(a).connect(out); o.start(t0); o.stop(t0 + d + .02); };
const S = {
  tap: (t) => note(520, t, .09, .04, "triangle"), go: (t) => { note(440, t, .1, .045, "triangle"); note(660, t + .06, .14, .045, "triangle"); }, no: (t) => note(200, t, .16, .05, "triangle", 150), pop: (t) => note(740, t, .12, .022, "sine", 880), ok: (t) => { note(660, t, .14, .03); note(990, t + .08, .22, .026); },
  soigne: (t) => [659, 880, 1109].forEach((f, i) => note(f, t + i * .07, .32, .032)), sauve: (t) => { note(131, t, .5, .07, "triangle"); [523, 659, 784, 1047].forEach((f, i) => note(f, t + .05 + i * .08, .5, .042)); }, devant: (t) => { note(587, t, .16, .04, "triangle"); note(880, t + .1, .32, .04, "triangle"); }, derriere: (t) => { note(587, t, .16, .035, "triangle"); note(440, t + .1, .3, .035, "triangle"); },
  amb: (t) => { for (let i = 0; i < 4; i++) note(i % 2 ? 460 : 560, t + i * .32, .3, .018, "triangle"); }, alerte: (t) => { for (let i = 0; i < 3; i++) note(880, t + i * .2, .13, .05, "square"); }, mal: (t) => { note(110, t, .35, .11, "sine", 42); note(330, t, .25, .045, "triangle", 247); note(247, t + .2, .35, .045, "triangle", 196); }, bebe: (t) => [523, 659, 784, 1047].forEach((f, i) => note(f, t + i * .1, .3, .035)), fin: (t) => [392, 523, 659, 784].forEach((f, i) => note(f, t + i * .13, .5, .04)), debut: (t) => [523, 784].forEach((f, i) => note(f, t + i * .12, .3, .04)),
};
export const jouer = (k) => {
  if (!son.on || !son.actif) return; try { if (!ctx) { ctx = new (window.AudioContext || window.webkitAudioContext)(); out = ctx.createDynamicsCompressor(); out.connect(ctx.destination); } if (ctx.state === "suspended") ctx.resume(); const t = ctx.currentTime + .01; if (last[k] && t - last[k] < .14) return; last[k] = t; S[k]?.(t); } catch {}
};
/** Une vibration, là où le téléphone le permet ; coupée avec le son. */
export const vibrer = (m) => { if (son.on && son.actif) try { navigator.vibrate?.(m); } catch {} };
export const basculer = () => { son.on = !son.on; try { localStorage.setItem("pouls-son", son.on ? "1" : "0"); } catch {} if (son.on) jouer("tap"); return son.on; };
