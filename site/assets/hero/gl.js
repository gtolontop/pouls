// Le rendu : le décor et tout ce qui vit, en vrais maillages modélisés dans Blender, dans le même tampon de profondeur. Un
// personnage passe derrière un mur sans qu'on ait rien à trier, et tout reste net quand on zoome.
//
// Une vue isométrique vraie : ux = (x - y)·cos30, uy = (x + y)/2 - z. La profondeur d'un point est x + y + z,
// soit 2·uy + 3z : à un pixel donné uy est le même pour tous, il ne reste donc que 3z. Un sol a partout la même profondeur, à l'unité près de la puce :
// deux sols posés l'un sur l'autre ne se disputent plus aucun pixel, et toute la précision sert à la hauteur (PMIN à PMAX, en 3z).
// Chaque chose qui bouge a une ligne dans une texture de nombres : ses os (3 × 4), sa palette, ses réglages.
import { lire, lireVille } from "./maille.js";

const PMIN = -160, PMAX = 900;
const COMMON = `#version 300 es
precision highp float; precision highp int;
const float C30 = 0.8660254;
uniform vec4 uCam; uniform vec2 uView;
vec4 clip(vec3 g, float bias){ vec2 p = vec2((g.x - g.y) * C30, (g.x + g.y) * .5 - g.z) * uCam.x + uCam.yz;
  return vec4(p.x / uView.x * 2. - 1., 1. - p.y / uView.y * 2., clamp((${PMAX}. - (3. * g.z + bias)) / ${PMAX - PMIN}., 0., 1.) * 2. - 1., 1.); }
// Le trait : le sommet s'écarte de e points vers q, mais garde la profondeur de son objet, pas celle de l'endroit de l'écran où il arrive.
vec4 ecarte(vec4 c, vec2 q, float e){ float l = length(q); q *= e / (l > .001 ? l : 1.); return vec4(c.xy + q / uView * 2., c.z - 4. * q.y / uCam.x / ${PMAX - PMIN}., 1.); }`;

// Ce qui donne sa matière à un aplat, commun aux trois nuanceurs. arete : l'arrondi qui regarde la lumière accroche un filet clair ; reflet : sur ce qui
// est lisse et plat (vitre, inox, plastique verni), deux barres de lumière en biais, qui s'effacent avant de devenir plus fines qu'un pixel.
const MATIERE = `
float arete(vec3 n){ return smoothstep(.91, .99, dot(n, vec3(.1586, .7019, .6944))); }
float reflet(vec3 w, vec3 n){ float d = (w.x - w.y) * .078 + (w.z - (w.x + w.y) * .5) * .052, f = fwidth(d) + .002, q = fract(d); return step(.985, max(n.x, max(n.y, n.z))) * (smoothstep(.10 - f, .10 + f, q) * smoothstep(.34 + f, .34 - f, q) + .7 * smoothstep(.40 - f, .40 + f, q) * smoothstep(.46 + f, .46 - f, q)) * smoothstep(.09, .025, f); }`;

// Le décor (art/build.py). Les sols portent la lumière calculée par Cycles, vue de dessus ; le reste prend celle des personnages.
// Les réglages d'une salle, d'un seul envoi : onze appels par salle et par passe pesaient plus que le dessin.
const SALLE = `uniform vec4 uQ[7];
#define uOff uQ[0].xyz
#define uFade uQ[0].w
#define uB uQ[1]
#define uA uQ[2]
#define uGap uQ[3]
#define uNight uQ[4].xyz
#define uSnow uQ[4].w
#define uDim uQ[5].xyz
#define uHall uQ[6].xyz
`;
const VS_SET = COMMON + SALLE + `
layout(location=0) in vec3 aP; layout(location=1) in vec2 aF; layout(location=2) in vec4 aN; layout(location=3) in vec4 aC; layout(location=4) in vec4 aD;
uniform float uPx; uniform float uPied; uniform bool uInk; out vec3 vL; out vec3 vW; out vec3 vN; out vec4 vC; out vec3 vD; flat out vec2 vF;
void main(){ vec3 g = aP / vec3(50., 50., 400.), n = normalize(aN.xyz); vL = g; g += uOff; vW = g; vN = n; vC = aC; vD = aD.rgb; vF = vec2(aF.x, aN.w < 0. ? aN.w * 127. + 256. : aN.w * 127.);
  int k = int(aF.y + .5);                           // 0 sans trait, 1 fin, 2 plein, 3 un sol, 4 un socle, qui a son trait : reculé de ce que descend le trait à ce zoom, sinon il mange le trait au pied des murs, par points
  if (uInk) { if (k == 0 || k == 3) { gl_Position = vec4(2., 2., 2., 1.); return; }
    gl_Position = ecarte(clip(g, -.03), vec2((n.x - n.y) * C30, n.z - (n.x + n.y) * .5), uPx * (k == 1 ? .62 : 1.)); }
  else gl_Position = clip(g, k > 2 ? -uPied : 0.); }`;
const FS_SET = `#version 300 es
precision highp float;
${SALLE}in vec3 vL; in vec3 vW; in vec3 vN; in vec4 vC; in vec3 vD; flat in vec2 vF; uniform sampler2D uL; uniform bool uInk; out vec4 o;
const vec3 L = vec3(-.314, .591, .743), H = vec3(.1586, .7019, .6944);` + MATIERE + `
float gap(float x, vec2 g){ return smoothstep(g.x, g.x + 3., x) * (1. - smoothstep(g.y - 3., g.y, x)); }
vec3 light(vec2 p){ if (uFade < 0.) p.x = min(p.x, uB.z - mix(2.2, 14., max(gap(p.y, uGap.xy), gap(p.y, uGap.zw)))); else if (uFade == 0.) p.y = min(p.y, uB.w - mix(2.2, 14., max(gap(p.x, uGap.xy), gap(p.x, uGap.zw)))); vec2 e = min(p - uB.xy, uB.zw - p); return mix(vec3(1.), texture(uL, mix(uA.xy, uA.zw, clamp((p - uB.xy) / (uB.zw - uB.xy), .003, .997))).rgb * 1.0851, uFade > 0. ? smoothstep(0., uFade, min(e.x, e.y)) : 1.); }
float line(float d, float w, float h){ return 1. - smoothstep(h, h + max(w, .001) * 1.2, abs(d)); }
void main(){ vec3 jour = uNight * mix(uDim, uHall, smoothstep(46., 48., uFade < 0. ? vL.x : vL.y));      // une chambre éteinte n'assombrit pas le couloir ; une coupure de courant, si

  if (uInk) { o = vec4(mix(vC.rgb * .3, vec3(.12, .18, .32), .7) * mix(vec3(1.), jour, .5), 1.); return; }
  int f = int(vF.x + .5); vec3 c = vC.rgb, n = normalize(vN); vec2 p = vL.xy;
  if (f == 1) { o = vec4(c, 1.); return; }
  if (f >= 4) {                                     // les motifs des sols, lissés à toutes les distances
    float s = max(vF.y, 1.) / 10.; vec2 q = p / s, w = fwidth(q) + .001;
    if (f == 4) { vec2 i = 2. * (abs(fract((q - .5 * w) * .5) - .5) - abs(fract((q + .5 * w) * .5) - .5)) / w; c = mix(c, vD, .5 - .5 * i.x * i.y); }
    else { float r = floor(q.y), k = f == 5 ? 4. : 1., x = q.x / k + (f == 5 ? .5 * mod(r, 2.) : 0.), g = max(line(fract(q.y + .5) - .5, w.y, .02), line((fract(x + .5) - .5) * k, w.x, .02)); if (f == 5) c *= .97 + .06 * fract(sin(floor(x) * 12.9 + r * 78.2) * 43758.5); c = mix(c, vD, g * min(1., .06 / max(w.x, w.y) + .25)); }
  }
  if (uSnow > 0. && n.z > .7) { float d = sin(p.x * .11 + 2. * sin(p.y * .05)) * sin(p.y * .13 + 1.7 * sin(p.x * .07)), r = p.x < -78. && p.x > -115. ? .30 + .25 * smoothstep(.55, 1., abs(sin((p.x + 97.) * .26))) : smoothstep(-1., -.35, d) * .55 + .42; vec2 e = min(p - uB.xy, uB.zw - p); r = mix(.9, r, smoothstep(4., 46., min(e.x, e.y))); c = mix(c, vec3(.95, .975, 1.) * mix(vec3(.80, .86, .86), vec3(1.), smoothstep(.66, 1., jour.x)), uSnow * r); }      // la neige, tassée sur la route
  if (vC.a < .99 && n.z > .7 && vL.z < 1.75) { o = vec4(c * jour * vC.a, vC.a); return; }      // l'ombre d'un mur sur l'herbe
  if (n.z > .7 && vL.z < 1.75) {                    // un sol ciré : les dalles du plafond s'y reflètent, très douces, étirées vers nous ; pas sur l'herbe
    vec2 r = vec2(vW.x - vW.y, (vW.x + vW.y) * .5) / vec2(34., 26.); r.x += .5 * mod(floor(r.y), 2.); r = abs(fract(r) - .5); float s = smoothstep(.36, .10, r.x) * smoothstep(.48, .12, r.y) * smoothstep(.17, .13, vC.g - max(vC.r, vC.b)) * (1. - .75 * smoothstep(.80, .92, min(c.r, min(c.g, c.b))));
    vec3 l = light(p); o = vec4(min(c * l * (1. + .05 * s) + .022 * s * l, 1.) * jour, 1.); return; }
  float t = smoothstep(-.12, .55, dot(n, L)); c *= mix(vec3(.80, .82, .91), vec3(1.03, 1.01, .985), t) * mix(vec3(.945, .95, .975), vec3(1.), smoothstep(.0, .7, n.z));
  c += .10 * arete(n) * (1. - c * .5);
  if (n.z < .5) c *= mix(vec3(.90, .91, .95), vec3(1.), smoothstep(0., 3.2, vL.z - (vW.x > -1.5 ? 1.2 : 0.)));   // le pied des murs et des meubles, un peu plus sombre
  if (f == 2) c += .22 * smoothstep(.93, .975, dot(n, normalize(H + vec3(.2, 0., .1)))) + .085 * reflet(vW, n);
  o = vec4(min(c, 1.) * jour, 1.); if (vC.a < .99) { float a = min(1., vC.a + .30 * reflet(vW, n)); o = vec4(mix(o.rgb, jour, a - vC.a) * a, a); }
}`;
// Les écrans : un rectangle tourné vers nous, dont l'image est calculée au pixel près.
const VS_SCR = COMMON + `
uniform vec4 uO; uniform vec4 uS; out vec2 vU; const vec2 Q[4] = vec2[4](vec2(0.), vec2(1., 0.), vec2(0., 1.), vec2(1.));
void main(){ vec2 q = Q[gl_VertexID]; vU = q; gl_Position = clip(uO.xyz + (uS.w > 0. ? vec3(0., (.5 - q.x) * uS.x, q.y * uS.y) : vec3((q.x - .5) * uS.x, 0., q.y * uS.y)), .9); }`;
const FS_SCR = `#version 300 es
precision highp float;
in vec2 vU; uniform vec4 uS; uniform vec4 uD; out vec4 o;
float bump(float x, float c, float w){ x = (x - c) / w; return exp(-x * x); }
float ecg(float u){ u = fract(u); return .13 * bump(u, .18, .035) - .16 * bump(u, .265, .012) + bump(u, .3, .014) - .28 * bump(u, .335, .013) + .24 * bump(u, .55, .055); }
float sat(float u){ u = fract(u); return .85 * bump(u, .3, .11) + .38 * bump(u, .56, .1); }
float seg(vec2 p, vec2 a, vec2 b){ vec2 d = b - a; return length(p - a - d * clamp(dot(p - a, d) / dot(d, d), 0., 1.)); }
float digit(vec2 p, int n){ int m = int[10](119, 36, 93, 109, 46, 107, 123, 37, 127, 111)[n]; float d = 9.; vec2 A = vec2(0., 2.), B = vec2(1., 2.), C = vec2(0., 1.), D = vec2(1.), E = vec2(0.), F = vec2(1., 0.);
  if ((m & 1) > 0) d = min(d, seg(p, A, B)); if ((m & 2) > 0) d = min(d, seg(p, A, C)); if ((m & 4) > 0) d = min(d, seg(p, B, D)); if ((m & 8) > 0) d = min(d, seg(p, C, D)); if ((m & 16) > 0) d = min(d, seg(p, C, E)); if ((m & 32) > 0) d = min(d, seg(p, D, F)); if ((m & 64) > 0) d = min(d, seg(p, E, F)); return d; }
float num(vec2 p, int n){ float d = 9.; if (n > 99) d = digit(p, n / 100); d = min(d, digit(p - vec2(1.7, 0.), (n / 10) % 10)); return min(d, digit(p - vec2(3.4, 0.), n % 10)); }
void main(){
  vec2 p = vU * uS.xy, px = fwidth(p) + 1e-4; float a = max(px.x, px.y), T = uD.x, k = uD.y; int ty = int(uS.z + .5); vec3 c = vec3(.055, .12, .2);
  if (ty == 1) {                                    // le scope : le tracé avance, la barre efface ce qui date
    vec3 G = k > 0. ? vec3(.35, 1., .62) : vec3(1., .36, .36), B = vec3(.36, .82, 1.); float W = uS.x * .68, x = p.x, head = fract(T * .45) * W, age = head - x; age += age < 0. ? W : 0.; float tm = T - age / W / .45;
    if (x < W && x > .1) {
      float d1 = 9., d2 = 9., st = max(.035, a * .5); for (int i = -3; i < 3; i++) { float x0 = x + float(i) * st, x1 = x0 + st, t0 = tm + float(i) * st / W / .45, t1 = t0 + st / W / .45;
        float e0 = k > 0. ? ecg(t0 * k) : .02 * sin(t0 * 21.), e1 = k > 0. ? ecg(t1 * k) : .02 * sin(t1 * 21.); d1 = min(d1, seg(p, vec2(x0, uS.y * .56 + e0 * uS.y * .34), vec2(x1, uS.y * .56 + e1 * uS.y * .34)));
        d2 = min(d2, seg(p, vec2(x0, uS.y * .12 + (k > 0. ? sat(t0 * k) : 0.) * uS.y * .22), vec2(x1, uS.y * .12 + (k > 0. ? sat(t1 * k) : 0.) * uS.y * .22))); }
      float f = smoothstep(0., W * .09, W - age) * (.35 + .65 * exp(-age / W * 1.6)), w = max(.045, a * .55); c += vec3(.0, .035, .05) * step(.5, fract(p.y / uS.y * 4.)) * .4;
      c = mix(c, G, f * (1. - smoothstep(w, w + a, d1))); c += G * f * .22 * exp(-d1 * 9.); c = mix(c, B, .9 * f * (1. - smoothstep(w * .85, w * .85 + a, d2))); }
    float q = uS.x * .052, n1 = num((p - vec2(uS.x * .71, uS.y * .55)) / q, int(uD.z)) * q, n2 = num((p - vec2(uS.x * .71, uS.y * .13)) / q, int(uD.w)) * q, w = max(.045, a * .4);
    c = mix(c, G, 1. - smoothstep(w, w + a, n1)); c = mix(c, B, 1. - smoothstep(w, w + a, n2));
    c = mix(c, x < W ? vec3(.10, .30, .32) : vec3(.12, .38, .40), x < W ? smoothstep(.34, .6, a) : smoothstep(.16, .34, a));      // de loin, une lueur : un tracé plus fin qu'un pixel grésillerait
  } else if (ty == 2) {                             // un poste : une barre, une liste, un graphique
    c = vec3(.95, .98, 1.); if (vU.y > .84) c = vec3(.16, .55, .72); else if (vU.x < .22) c = vec3(.82, .91, .96); else { float r = fract((vU.y + T * .015) * 7.), l = floor((vU.y + T * .015) * 7.), L = .4 + .45 * fract(sin(l * 91.7 + uD.w) * 437.5); float w = px.y / uS.y * 7.; c = mix(c, mix(vec3(.62, .74, .83), vec3(.2, .7, .66), step(.72, fract(l * .37 + uD.w))), mix(smoothstep(.35 - w * .5, .35 + w * .5, r) * (1. - smoothstep(.68 - w * .5, .68 + w * .5, r)), .33, smoothstep(.35, .8, w)) * step(.28, vU.x) * mix(step(vU.x, .28 + L), step(vU.x, .62), smoothstep(.35, .8, w))); }
  } else if (ty == 3) {                             // la coupe du scanner
    vec2 q = (vU - vec2(.5)) * vec2(uS.x / uS.y, 1.); float r = length(q * vec2(1., .82)), s = .5 + .5 * sin(T * .7); c = vec3(.03, .06, .1); if (k > .5) { c = mix(c, vec3(.86, .93, 1.), smoothstep(.40, .385, r) * smoothstep(.33, .345, r)); c = mix(c, vec3(.42, .5, .6) + .12 * sin(q.x * 38. + s * 4.) * sin(q.y * 31.), smoothstep(.325, .31, r)); c = mix(c, vec3(.13, .18, .26), smoothstep(.07, .05, length((q - vec2(.06 + .02 * s, .03)) * vec2(1.8, .8)))); c = mix(c, vec3(.13, .18, .26), smoothstep(.07, .05, length((q + vec2(.06 + .02 * s, -.03)) * vec2(1.8, .8)))); c += vec3(.1, .5, .6) * smoothstep(.02, 0., abs(vU.y - fract(T * .35))); } else c = mix(c, vec3(.2, .65, .8), smoothstep(a, 0., abs(vU.y - .5) - .02) * step(abs(vU.x - .5), .3));
  }
  o = vec4(c * mix(1., .9, 0.), 1.);
}`;

const SKIN = `
layout(location=0) in vec3 aP; layout(location=1) in vec3 aN; layout(location=2) in float aF; layout(location=3) in vec4 aB; layout(location=4) in vec4 aC; layout(location=5) in float aI;
uniform highp sampler2D uR;
vec4 T(int c){ return texelFetch(uR, ivec2(c, int(aI)), 0); }
mat4x3 bone(int b){ vec4 r0 = T(b * 3), r1 = T(b * 3 + 1), r2 = T(b * 3 + 2); return mat4x3(r0.x, r1.x, r2.x, r0.y, r1.y, r2.y, r0.z, r1.z, r2.z, r0.w, r1.w, r2.w); }
mat4x3 skin(){ int a = int(aB.x + .5); mat4x3 m = bone(a); float w = aB.z / 255.; if (w > .004) m = m * (1. - w) + bone(int(aB.y + .5)) * w; return m; }`;
const VS_M = COMMON + SKIN + `
uniform float uPx; uniform bool uInk;
out vec3 vW; out vec3 vN; out vec3 vC; flat out float vO; flat out float vF; flat out float vA; flat out float vG; flat out float vZ; flat out float vI;
void main(){
  mat4x3 m = skin(); vec3 g = m * vec4(aP * .01, 1.); vW = g; vO = aB.w; vN = normalize(mat3(m) * aN); int s = int(aC.a * 255. + .5);
  vC = s == 255 ? aC.rgb : T(48 + s).rgb; vec4 p = T(56); vF = aF; vA = p.x; vG = 1.; vI = step(1.5, p.w); vZ = 1. - (p.w - 2. * vI); if (p.w < -.5) { vI = -1.; vZ = -1. - p.w; } /* w moins 2 : déneigé */
  int b = int(aB.x + .5); if (int(aF + .5) == 1) vG = b < 4 ? T(57)[b] : b < 8 ? T(58)[b - 4] : 1.;
  if (uInk) {
    if (int(aF + .5) == 3 || int(aF + .5) == 1) { gl_Position = vec4(2., 2., 2., 1.); return; }
    gl_Position = ecarte(clip(g, aB.w > .5 ? .2 : -.5), vec2((vN.x - vN.y) * C30, vN.z - (vN.x + vN.y) * .5), uPx * p.y);
  } else gl_Position = clip(g, .35);
}`;
const FS_M = (fondu) => `#version 300 es
precision highp float;
in vec3 vW; in vec3 vN; in vec3 vC; flat in float vO; flat in float vF; flat in float vA; flat in float vG; flat in float vZ; flat in float vI; uniform bool uInk; uniform vec3 uNight; uniform float uSnow; out vec4 o;
const vec3 L = vec3(-.314, .591, .743), H = vec3(.1586, .7019, .6944);` + MATIERE + `
void main(){ vec3 N_ = mix(uNight, vec3(1., .975, .93), max(vI, 0.) * .86 * step(uNight.z, .995));
  float al = 1.;${fondu ? `
  { ivec2 q = ivec2(gl_FragCoord.xy) & 3; int k = q.x ^ q.y; float b = float(((k & 1) << 3) | ((q.y & 1) << 2) | (k & 2) | ((q.y & 2) >> 1)); al = vA + (b / 15. - .5) * .24 * step(.02, vA); if (al <= .01) discard; }` : ""}
  int f = int(vF + .5);
  if (uInk) { o = vec4(mix(vC * .3, vec3(.09, .14, .25), .62) * mix(vec3(1.), N_ * vZ, .5), al); return; }
  if (f == 1) { o = vec4(mix(vC * .45, min(vC * 1.12 + .04, 1.), vG), al); return; }
  // Deux tons francs, comme un aplat de dessin animé, sur un léger modelé ; un liseré clair du côté de la lumière.
  vec3 n = normalize(vN); float l = dot(n, L), w = fwidth(l) + .035, t = .3 * smoothstep(-.12, .55, l) + .7 * smoothstep(.12 - w, .12 + w, l);
  vec3 V = vec3(.5774), c = vC * mix(vec3(.71, .72, .88), vec3(1.05, 1.03, 1.), t) + vC * .05 * max(n.z, 0.); c = max(mix(vec3(dot(c, vec3(.3, .59, .11))), c, 1.1), 0.); c *= 1. + .16 * t * smoothstep(.62, .8, 1. - max(dot(n, V), 0.));
  if (abs(vI) < .5) c = mix(c, vec3(.95, .975, 1.) * mix(.86, 1., t) * mix(vec3(.80, .86, .86), vec3(1.), smoothstep(.66, 1., uNight.x)), uSnow * .92 * smoothstep(.42, .78, n.z));
  if (vO > .5) c = c * mix(vec3(.955, .96, .98), vec3(1.), smoothstep(0., .7, n.z)) + .07 * arete(n) * (1. - c * .5);
  if (f == 2) c += .34 * smoothstep(.93, .975, dot(n, normalize(H + vec3(.2, 0., .1)))) + .10 * vO * reflet(vW, n);
  o = vec4(min(c, 1.) * N_ * vZ, al);
}`;
// Le fondu d'une arrivée ou d'un départ : la couverture du MSAA, plus fine qu'une trame. Il a son programme : le « discard » empêche la puce d'un
// téléphone d'écarter d'avance ce qui est caché, on ne le paie que pour ceux qui apparaissent.
// L'ombre portée : le même maillage, couché sur le sol le long de la lumière.
const VS_S = COMMON + SKIN + `
void main(){ vec3 g = skin() * vec4(aP * .01, 1.); vec4 p = T(56); float h = max(0., g.z - p.z); gl_Position = clip(vec3(g.x + .4226 * h, g.y - .7954 * h, p.z), .4); }`;
const OMBRE_T = `uniform sampler2D uC; uniform highp vec4 uQ; float deja(){ return step(textureLod(uC, gl_FragCoord.xy * uQ.xy + uQ.zw, 0.).a, .5); }`;      // la toile : là où une ombre de la ville est déjà peinte
const FS_S = (toile) => `#version 300 es
precision mediump float; uniform float uA; out vec4 o; ${toile ? OMBRE_T : ""} void main(){ ${toile ? "if (deja() > .5) discard;" : ""} o = vec4(.10, .12, .30, 1.) * uA; }`;

// Une lumière au sol : une tache douce, qui s'ajoute à ce qu'elle éclaire ; ou un halo, dressé face à nous (uO.w). Lampadaires, phares, gyrophares.
const VS_P = COMMON + `
uniform vec4 uO; uniform vec4 uS; out vec2 vU; const vec2 Q[4] = vec2[4](vec2(-1.), vec2(1., -1.), vec2(-1., 1.), vec2(1.));
void main(){ vec2 q = Q[gl_VertexID], r = q * uS.xy; vU = q; vec3 e = uO.w > .5 ? vec3(r.x * .57735, -r.x * .57735, r.y) : vec3(r.x * uS.z - r.y * uS.w, r.x * uS.w + r.y * uS.z, 0.); gl_Position = clip(uO.xyz + e, uO.w > .5 ? 8. : .3); }`;
const FS_P = (toile) => `#version 300 es
precision mediump float; in vec2 vU; uniform vec4 uD; out vec4 o; ${toile ? OMBRE_T + " uniform float uA;" : ""}
void main(){ vec2 q = vU; if (uD.w > .5) { float u = q.x * .5 + .5; q = vec2(q.x, q.y / (.25 + .75 * u)); } float r = max(0., 1. - dot(q, q)); o = vec4(uD.rgb * r * r * (uD.w > .5 ? 1.5 - .5 * (q.x + 1.) : 1.), 0.)${toile ? " * (1. - uA * deja())" : ""}; }`;
// La toile posée à l'écran : ses couleurs et sa profondeur, en un rectangle (uO : en points de l'écran ; uS : le même dans la toile).
const VS_C = `#version 300 es
precision highp float; uniform vec2 uView; uniform vec4 uO; uniform vec4 uS; out vec2 vU;
void main(){ vec2 q = vec2(gl_VertexID & 1, gl_VertexID >> 1), p = mix(uO.xy, uO.zw, q); vU = mix(uS.xy, uS.zw, q); gl_Position = vec4(p.x / uView.x * 2. - 1., 1. - p.y / uView.y * 2., 0., 1.); }`;
const FS_C = `#version 300 es
precision highp float; in vec2 vU; uniform sampler2D uC; uniform highp sampler2D uZ; out vec4 o; void main(){ o = vec4(textureLod(uC, vU, 0.).rgb, 1.); gl_FragDepth = textureLod(uZ, vU, 0.).r; }`;

// Les carreaux à refaire (la retouche, plus bas) : le décor y est remis depuis la toile, couleurs et profondeur. aR : un rectangle, en pixels.
const VS_D = `#version 300 es
precision highp float; layout(location=0) in vec4 aR; uniform vec2 uView;
void main(){ vec2 p = mix(aR.xy, aR.zw, vec2(gl_VertexID & 1, gl_VertexID >> 1)); gl_Position = vec4(p.x / uView.x * 2. - 1., 1. - p.y / uView.y * 2., 0., 1.); }`;
const FS_D = `#version 300 es
precision highp float; uniform sampler2D uC; uniform highp sampler2D uZ; uniform vec4 uQ; out vec4 o; void main(){ vec2 u = gl_FragCoord.xy * uQ.xy + uQ.zw; o = vec4(textureLod(uC, u, 0.).rgb, 1.); gl_FragDepth = textureLod(uZ, u + .25 / vec2(textureSize(uZ, 0)), 0.).r; }`;      // le quart de point : deux fois plus fine, la toile a un coin de points sous chaque centre, et l'arrondi en choisirait un au hasard

// La ville autour de l'hôpital (jeu/ville.js, art/ville.py) : un terrain d'un seul tenant et des modèles posés par exemplaires. Rien n'y bouge,
// sauf le feuillage et l'eau, dans le nuanceur. iA : la place et la taille ; iB : le cap (cosinus, sinus), un hasard, la hauteur du sol où tombe
// l'ombre ; iC, iD, iE : trois teintes (iC.a : l'étirement le long de x).
const VILLE_IN = `
layout(location=0) in vec3 aP; layout(location=1) in vec2 aF; layout(location=2) in vec4 aN; layout(location=3) in vec4 aC; layout(location=4) in vec4 aD;
layout(location=5) in vec4 iA; layout(location=6) in vec4 iB; layout(location=7) in vec4 iC; layout(location=8) in vec4 iD; layout(location=9) in vec4 iE; uniform float uT;
vec3 loc(){ vec3 l = aP * .02 * iA.w; l.x *= iC.a * 1.9921875; if (int(aF.x + .5) == 8) { float g = .6 + .4 * sin(uT * .31 + iA.x * .02); l.xy += g * .013 * l.z * vec2(sin(uT * 1.3 + iA.x * .13 + l.x * .06), sin(uT * 1.05 + iA.y * .11 + l.z * .05)); } return l; }
vec3 tourne(vec3 v){ return vec3(iB.x * v.x - iB.y * v.y, iB.y * v.x + iB.x * v.y, v.z); }`;
const VS_V = COMMON + VILLE_IN + `
uniform float uPx; uniform float uPied; uniform bool uInk; out vec3 vL; out vec3 vP; out vec3 vN; out vec3 vC; out vec4 vD; flat out vec3 vF; flat out float vS;
void main(){ vec3 l = loc(), g = tourne(l) + iA.xyz, n = normalize(tourne(aN.xyz)); int s = int(aC.a * 255. + .5), k = int(aF.y + .5); vN = n; vD = aD; vP = aP * .02; vS = float(s);
  vC = s == 0 ? iC.rgb * aC.rgb * 1.275 : s == 1 ? iD.rgb * aC.rgb * 1.275 : s == 2 ? iE.rgb * aC.rgb * 1.275 : aC.rgb; vL = vec3(g.xy, l.z); vF = vec3(aF.x, aN.w * 127., iB.z);
  if (s == 1 && iD.r + iD.g + iD.b == 0. || s == 2 && iE.r + iE.g + iE.b == 0.) { gl_Position = vec4(2., 2., 2., 1.); return; }      // teinte noire : la plante n'a pas de fleurs en cette saison
  if (uInk) { if (k == 0 || k == 3) { gl_Position = vec4(2., 2., 2., 1.); return; }
    gl_Position = ecarte(clip(g, -.03), vec2((n.x - n.y) * C30, n.z - (n.x + n.y) * .5), uPx * (k == 1 ? .62 : 1.)); }
  else gl_Position = clip(g, k > 2 ? -uPied : 0.); }`;
const FS_V = `#version 300 es
precision highp float;
in vec3 vL; in vec3 vP; in vec3 vN; in vec3 vC; in vec4 vD; flat in vec3 vF; flat in float vS; uniform bool uInk; uniform vec3 uNight; uniform float uSnow; uniform float uSec; uniform float uHiver; uniform float uPluie; uniform float uT; uniform vec4 uBase; uniform vec3 uFond; out vec4 o;
const vec3 L = vec3(-.314, .591, .743), H = vec3(.1586, .7019, .6944);` + MATIERE + `
float line(float d, float w, float h){ return 1. - smoothstep(h, h + max(w, .001) * 1.2, abs(d)); }
float h2(vec2 p){ return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
// Les ronds des gouttes : une par case, chacune à son rythme ; ils s'effacent de loin, avant de devenir plus fins qu'un pixel.
float ronds(vec2 p, float s, float k){ vec2 q = p / s, i = floor(q); float w = fwidth(q.x), b = h2(i + k), u = fract(uT * .9 + b * 7.), n = floor(uT * .9 + b * 7.); vec2 z = fract(q) - .5 - .4 * (vec2(h2(i + n), h2(i + n + 4.7)) - .5); return smoothstep(.03 + w, 0., abs(length(z) - .30 * u)) * (1. - u) * smoothstep(.12, .04, w); }
void main(){ vec3 jour = uNight, c = min(vC, 1.); float nuit = smoothstep(.05, .22, 1. - dot(uNight, vec3(.3333))); int f = int(vF.x + .5); vec3 n = normalize(vN); vec2 p = vL.xy;
  if (uInk) { o = vec4(mix(mix(c * .3, vec3(.12, .18, .32), .7), vec3(.50, .57, .69), uSnow * .62) * mix(vec3(1.), jour, .5), 1.); return; }      // sous la neige le trait pâlit : noir sur blanc, il scintille dès que la vue bouge
  if (f == 1) { o = vec4(c, 1.); return; }
  if (f == 14) { vec2 e = max(uBase.xy - p, p - uBase.zw); float d = length(max(e, 0.)) + min(max(e.x, e.y), 0.); o = vec4(uFond * mix(.80, 1., smoothstep(-6., 46., d)), 1.); return; }      // l'ombre du socle sur la table
  vec3 blanc = vec3(.95, .975, 1.) * mix(vec3(.80, .86, .86), vec3(1.), smoothstep(.66, 1., jour.x));
  if (f >= 4 && f != 8 && f != 9) {                 // les sols, leurs motifs lissés à toutes les distances
    float s = max(vF.y, 1.); vec2 q = p / s, w = fwidth(q) + .001;
    if (f == 4) { vec2 i = 2. * (abs(fract((q - .5 * w) * .5) - .5) - abs(fract((q + .5 * w) * .5) - .5)) / w; c = mix(c, vD.rgb, .5 - .5 * i.x * i.y); }
    else if (f == 7) { float u = (p.x - p.y) / s, v = fwidth(u) + .001, t = smoothstep(-v, v, abs(fract(u) - .5) - .25); c = mix(c, vD.rgb, t * .55); vec2 k = floor(p / 3.4), z = fract(p / 3.4) - .5 - .5 * (vec2(h2(k), h2(k + 7.)) - .5); float g = fwidth(p.x) / 3.4; c *= 1. - .07 * step(.62, h2(k + 3.)) * smoothstep(.16 + g, .10, length(z * vec2(1., 1.6))) * smoothstep(.5, .2, g);
      if (g < .06) { vec2 e = vec2(p.x - p.y, -(p.x + p.y) * .5) / vec2(1.5, 2.1); e.y += .5 * mod(floor(e.x), 2.); vec2 i = floor(e), j = fract(e) - .5; float b = h2(i), a = fwidth(e.x) * .7, y = clamp(j.y + .4 * b, 0., .55); j.x -= .5 * (h2(i + 2.) - .5) + (b - .5) * 1.7 * y * y; c = mix(c, c * mix(vec3(.84, .90, .78), vec3(1.10, 1.06, .97), step(.5, h2(i + 5.))), .75 * smoothstep(.30, .62, h2(floor(i / vec2(5., 3.)) + 9.) * .6 + b * .4) * smoothstep(.05 + a, .05 - y * .08, abs(j.x)) * step(0., j.y + .4 * b) * smoothstep(.56, .46, j.y + .4 * b) * smoothstep(.06, .025, g)); } }      // de tout près, des brins
    else if (f == 12) { float a = sin(p.x * .19 + uT * .9 + 1.6 * sin(p.y * .13 - uT * .5)) * sin(p.y * .23 - uT * .7 + 1.3 * sin(p.x * .11)); c = mix(c, vD.rgb, .75 * smoothstep(.55, .75, a)); }
    else if (f != 10) { float r = floor(q.y), k = f == 5 ? 4. : f == 13 ? 2. : 1., x = q.x / k + (f == 6 ? 0. : .5 * mod(r, 2.)), g = max(line(fract(q.y + .5) - .5, w.y, .02), line((fract(x + .5) - .5) * k, w.x, .02)); if (f != 6) c *= .965 + .07 * h2(vec2(floor(x), r)); c = mix(c, vD.rgb, g * min(1., .06 / max(w.x, w.y) + .2)); }
    else { float g = fwidth(p.x) * 3.; if (g < .5) c *= 1. + (.05 * h2(floor(p * 3.)) - .025) * smoothstep(.5, .15, g); }      // le grain du bitume
    if (n.z > .7) { if (f == 7) c = mix(c, dot(c, vec3(.35, .55, .1)) * vec3(1.16, 1.04, .62), uSec * .7); if (f == 7) c = mix(c, dot(c, vec3(.35, .55, .1)) * vec3(.90, 1., .76), uHiver); float d = sin(p.x * .11 + 2. * sin(p.y * .05)) * sin(p.y * .13 + 1.7 * sin(p.x * .07)); c = mix(c, blanc, uSnow * clamp(vD.a * (1.12 + .4 * d) - .08, 0., .96) * (vD.a < .45 ? .42 : 1.));
      if (uPluie > 0.) {                            // mouillé : plus sombre, plus dense ; sur le dur, des flaques où le ciel se pose
        c *= mix(1., f == 7 ? .90 : f == 12 ? .94 : .80, uPluie); float g = fwidth(p.x);
        if (f != 7 && f != 12) { float m = sin(p.x * .087 + 1.9 * sin(p.y * .063)) * sin(p.y * .103 + 1.6 * sin(p.x * .071)) + .13 * sin(p.x * .43 + 1.3 * sin(p.y * .37)) + .09 * sin(p.y * .017 - p.x * .023), a = smoothstep(.66, .72 + g * .03, m), v = .5 + .5 * sin((p.x - p.y) * .083 + sin((p.x - p.y) * .031) * 2.);
          c = mix(c, vec3(.68, .77, .88) * (.84 + .22 * v), uPluie * (.05 * v + .40 * a)); c *= 1. - .09 * uPluie * smoothstep(.54, .66, m) * (1. - a); c += uPluie * (.20 * a + .055) * ronds(p, 5.2, 0.); }
        else if (f == 12) c += .16 * uPluie * (ronds(p, 4.6, 0.) + ronds(p + 2.1, 3.3, 9.)); }
      o = vec4(c * jour, 1.); return; }
  }
  c *= 1. - .10 * uPluie * smoothstep(.2, .7, n.z); float l = dot(n, L), t = smoothstep(-.12, .55, l);
  if (f == 8) {                                     // le feuillage : deux tons francs, comme les personnages
    float w = fwidth(l) + .05; t = .35 * t + .65 * smoothstep(.12 - w, .12 + w, l); c = mix(c, dot(c, vec3(.35, .55, .1)) * vec3(1.2, 1.04, .6), uSec * .45); c = c * mix(vec3(.70, .74, .88), vec3(1.05, 1.03, 1.), t) + c * .05 * max(n.z, 0.); c *= 1. + .14 * t * smoothstep(.62, .8, 1. - max(dot(n, vec3(.5774)), 0.));
    if (vF.y > 9.) { vec3 q = vP / 1.5; float g = fwidth(q.x) + fwidth(q.y) + fwidth(q.z); if (g < .5) { vec3 i = floor(q), j = fract(q) - .5; float b = h2(i.xy + i.z * 7.31); j -= .34 * (vec3(b, h2(i.yz + 3.1), h2(i.zx + 9.7)) - .5); float d = length(j * vec3(1., 1., 1.7)); c *= 1. + (b > .5 ? .10 : -.09) * step(.22, abs(b - .5)) * smoothstep(.36 + g * .5, .30 - g * .3, d) * smoothstep(.5, .15, g); } }      // les feuilles, par petites touches
  } else {
    if (vS == 1. && f == 0 && n.z > .25) { vec3 m = normalize(cross(dFdx(vL), dFdy(vL))); m *= m.z < 0. ? -1. : 1.; if (m.z > .25 && m.z < .97) {      // les tuiles d'un toit : des rangs qui se chevauchent, chacune un peu à elle
      vec2 q = vec2(dot(p, normalize(vec2(-m.y, m.x))) / 2.3, vL.z / (1.9 * sqrt(1. - m.z * m.z))), w = fwidth(q) + .001; float r = floor(q.y); q.x += .5 * mod(r, 2.); float k = smoothstep(.42, .12, max(w.x, w.y)), y = fract(q.y), x = abs(fract(q.x) - .5);
      c *= 1. + k * ((.10 * h2(vec2(floor(q.x), r)) - .05) - .16 * (1. - smoothstep(.04, .13 + w.y, y)) + .07 * smoothstep(.13, .3, y) * smoothstep(.5, .3, y) - .10 * smoothstep(.45 - w.x, .47, x)); } }
    c *= mix(vec3(.80, .82, .91), vec3(1.03, 1.01, .985), t) * mix(vec3(.95, .955, .98), vec3(1.), smoothstep(0., .7, n.z)); c += .09 * arete(n) * (1. - c * .5); }
  if (n.z < .5 && vF.y > .5) c *= mix(vec3(.88, .89, .94), vec3(1.), smoothstep(0., 5., vL.z));      // le pied des murs, un peu plus sombre
  if (f == 9) { o = vec4(mix(min(c, 1.) * jour, vec3(1., .93, .74), nuit), 1.); return; }
  if (f == 2) c += .22 * smoothstep(.93, .975, dot(n, normalize(H + vec3(.2, 0., .1)))) + .08 * reflet(vL, n);
  if (f == 3) { float q = fract(vL.z * .09 + (p.x - p.y) * .045); c += .10 * smoothstep(.52, .56, q) * smoothstep(.80, .76, q); float on = step(fract(vD.a * 3.7 + vF.z * 5.3), .56) * nuit; o = vec4(mix(min(c, 1.) * jour * mix(1., .72, nuit), vD.rgb, on), 1.); return; }
  c = mix(c, blanc * mix(.86, 1., t), uSnow * .94 * smoothstep(.42, .72, n.z)); o = vec4(min(c, 1.) * jour, 1.); }`;
const VS_VS = COMMON + VILLE_IN + `
out vec2 vG; void main(){ vec3 g = tourne(loc()) + iA.xyz; float h = max(0., g.z - iB.w); vG = vec2(g.x + .4226 * h, g.y - .7954 * h); gl_Position = clip(vec3(vG, iB.w), .05); }`;
// Aucune ombre ne tombe à côté de la maquette.
const FS_VS = `#version 300 es
precision highp float; in vec2 vG; uniform float uA; uniform vec4 uBase; out vec4 o; void main(){ if (any(lessThan(vG, uBase.xy)) || any(greaterThan(vG, uBase.zw))) discard; o = vec4(.10, .12, .30, 1.) * uA; }`;

// Ce qui tombe du ciel. Chaque goutte a sa colonne dans le monde (le décor défile, la pluie ne colle pas à l'écran) ; la carte seule la fait tomber. Rien
// ne tombe dans l'hôpital, ni même devant : une goutte s'efface là où, sur l'image, elle passerait au-dessus d'un de ses sols (uM, la carte des toits).
const VS_T = COMMON + `
uniform sampler2D uM; uniform vec4 uBase; uniform vec4 uC; uniform float uT; uniform float uNeige; out vec2 vU; out float vA;
const vec2 Q[4] = vec2[4](vec2(-1.), vec2(1., -1.), vec2(-1., 1.), vec2(1.));
float h1(float n){ return fract(sin(n * 12.9898) * 43758.5453); }
float libre(vec3 g){ vec2 p = g.xy - g.z, t = (p - uBase.xy) / (uBase.zw - uBase.xy); return any(lessThan(t, vec2(0.))) || any(greaterThan(t, vec2(1.))) ? 1. : 1. - step(.5, textureLod(uM, t, 0.).r); }
void main(){ float n = float(gl_InstanceID), v = uNeige > .5 ? .075 + .05 * h1(n + .3) : 1.25 + .5 * h1(n + .3), k = uT * v + h1(n + .7), u = fract(k), c = mod(floor(k), 97.); vU = Q[gl_VertexID]; vA = 0.; gl_Position = vec4(2., 2., 2., 1.);
  vec2 p = uC.xy + mod(vec2(h1(n * 1.37 + c), h1(n * 2.11 + c + .5)) * uC.z - uC.xy + .5 * uC.z, uC.z) - .5 * uC.z; if (any(lessThan(p, uBase.xy)) || any(greaterThan(p, uBase.zw))) return;
  float H = 78., L = uNeige > .5 ? 0. : clamp(13. / uCam.x, 1.6, 16.); vec3 g = vec3(p, (1. - u) * H); if (uNeige > .5) g.xy += vec2(sin(uT * .7 + n), cos(uT * .5 + n * 1.7)) * 3.; else g.xy += vec2(.10, -.10) * g.z;
  vec3 b = g + vec3(.10, -.10, 1.) * L; vA = libre(g) * libre(b) * libre(g + vec3(4., 4., 0.)) * libre(g - vec3(4., 4., 0.)) * smoothstep(0., .06, u) * smoothstep(1., .985, u); if (vA < .01) return;
  if (uNeige > .5) { gl_Position = clip(g, .5); gl_Position.xy += vU * clamp(uCam.x * (.30 + .28 * h1(n)), 1.5, 6.) / uView * 2.; } else { gl_Position = clip(vU.y > 0. ? b : g, .5); gl_Position.x += vU.x * .75 / uView.x * 2.; } }`;
const FS_T = `#version 300 es
precision mediump float; in vec2 vU; in float vA; uniform vec4 uD; uniform highp float uNeige; out vec4 o;
void main(){ float a = uD.a * vA * (uNeige > .5 ? smoothstep(1., .55, length(vU)) : .55 - .45 * vU.y); o = vec4(uD.rgb * a, a); }`;

// Une promesse qui ne répond pas à temps est rompue.
const borner = (p, ms) => { let t; return Promise.race([p, new Promise((_, non) => { t = setTimeout(() => non(new Error("trop long")), ms); })]).finally(() => clearTimeout(t)); };
// Le réseau d'un téléphone lâche parfois une requête : quatre essais, téléchargement compris, avant de renoncer.
// Une réponse peut commencer puis ne plus jamais avancer (réseau saturé, téléphone qui change d'antenne). Quinze secondes sans un octet, tous fichiers confondus : on rompt, et on redemande sans repasser par le cache.
let recus = 0; const prendre = async (url) => {
  for (let n = 1; ; n++) {
    const A = new AbortController(); let v = recus, muet = 0; const t = setInterval(() => { if (v !== recus) { v = recus; muet = 0; } else if (++muet > 14) A.abort(); }, 1000);
    try {
      const r = await window.fetch(url, { signal: A.signal, ...(n > 1 && { cache: "reload" }) }); recus++; if (!r.ok) throw new Error(url); if (!r.body) return new Response(await r.blob());
      const L = r.body.getReader(), l = []; for (;;) { const { done, value } = await L.read(); recus++; if (done) return new Response(new Blob(l, { type: r.headers.get("content-type") || "" })); l.push(value); }
    } catch (e) { if (n > 3) throw e; await new Promise((q) => setTimeout(q, 500 * n)); } finally { clearInterval(t); }
  }
};
const bitmap = async (url, raw) => { const r = await prendre(url); if (!r.ok) throw new Error(url); const b = await r.blob(), lit = () => borner(createImageBitmap(b, raw ? { colorSpaceConversion: "none", premultiplyAlpha: "none" } : {}), 6e4); return lit().catch(lit); };

export const ROWW = 60, MAXROWS = 1024;
// En dessous de tant de points par unité, un détail moins fin (art/maillage.py) : ce qui s'en va fait moins d'un point.
const LOIN = [8.5, 3.6];
// Encore plus loin, un quatrième niveau, calculé ici, un modèle à la fois et seulement quand on le voit de là : les sommets d'une même case, de même teinte et tournés pareil, n'en font plus qu'un. La case (GRAIN,
// en unités) reste sous le point à l'écran : rien ne change à l'œil, la carte a deux fois moins de triangles. TRES : en points par unité ; OMBRE : pour les ombres.
const TRES = 1.75, OMBRE = 2.6, GRAIN = 1;
/** Les triangles [a, a + n[ de I, fondus. S : les sommets de 20 octets ; v0 : le premier du modèle ; e : une unité ; cle : les octets à respecter ; plat : sans regarder où tournent les faces (le trait, l'ombre). */
const fondre = (S, P, B, I, a, n, v0, e, cle, plat) => {
  const vus = new Map(), rep = new Map(), out = [], g = e * GRAIN, cote = (o) => { const x = B[o], y = B[o + 1], z = B[o + 2], i = Math.abs(z) >= Math.max(Math.abs(x), Math.abs(y)) ? 2 : Math.abs(y) > Math.abs(x) ? 1 : 0; return i * 2 + (B[o + i] > 0); };
  const un = (i) => { let r = rep.get(i); if (r != null) return r; const v = v0 + i, o = v * 20; let h = plat ? 7 : cote(o + 8); for (const c of cle) h = Math.imul(h ^ S[o + c], 16777619); const k = ((Math.round(P[v * 10] / g) & 511) * 262144 + (Math.round(P[v * 10 + 1] / g) & 511) * 512 + (Math.round(P[v * 10 + 2] / g) & 511)) * 67108864 + (h >>> 6); r = vus.get(k); if (r == null) vus.set(k, (r = i)); rep.set(i, r); return r; };
  // Pièce par pièce : celle qui y perdrait son volume (un mât, un barreau) reste comme elle est.
  const chef = new Map(), qui = (k) => { let c = k; while (chef.get(c) !== c) c = chef.get(c); while (k !== c) { const m = chef.get(k); chef.set(k, c); k = m; } return c; }, lieu = (i) => { const o = (v0 + i) * 10, k = (P[o] + 32768) * 4294967296 + (P[o + 1] + 32768) * 65536 + P[o + 2] + 32768; if (!chef.has(k)) chef.set(k, k); return k; };
  for (let j = a; j < a + n; j += 3) { const c = qui(lieu(I[j])); chef.set(qui(lieu(I[j + 1])), c); chef.set(qui(lieu(I[j + 2])), c); }
  const aire = (x, y, z) => { const p = (v0 + x) * 10, q = (v0 + y) * 10, r = (v0 + z) * 10, a0 = P[q] - P[p], a1 = P[q + 1] - P[p + 1], a2 = P[q + 2] - P[p + 2], b0 = P[r] - P[p], b1 = P[r + 1] - P[p + 1], b2 = P[r + 2] - P[p + 2]; return Math.hypot(a1 * b2 - a2 * b1, a2 * b0 - a0 * b2, a0 * b1 - a1 * b0); }, pieces = new Map();
  for (let j = a; j < a + n; j += 3) { const k = qui(lieu(I[j])); let q = pieces.get(k); if (!q) pieces.set(k, (q = { t: [], f: [], av: 0, ap: 0 })); const x = un(I[j]), y = un(I[j + 1]), z = un(I[j + 2]); q.t.push(I[j], I[j + 1], I[j + 2]); q.av += aire(I[j], I[j + 1], I[j + 2]); if (x !== y && y !== z && x !== z) { q.f.push(x, y, z); q.ap += aire(x, y, z); } }
  for (const q of pieces.values()) for (const i of q.ap > .72 * q.av && q.ap < 1.3 * q.av ? q.f : q.t) out.push(i); return out;
};
// Au-dessus de tant de points par unité, les rondeurs se refont (relief.js) ; FLECHE : l'écart qu'on laisse à la vraie courbe ; PLEIN : ce que l'on en garde, en octets.
const PRES = 12, FLECHE = .035, PLEIN = 64e6;

// smoothstep n'est défini que si sa première borne est la plus petite ; nos nuanceurs s'en servent dans les deux sens. La nôtre donne partout le même résultat.
const LISSE = ["float", "vec2", "vec3"].map((T) => `${T} lisse(float a, float b, ${T} x){ ${T} t = clamp((x - a) / (b - a), 0., 1.); return t * t * (3. - 2. * t); }`).join("\n");
const lisser = (src) => { if (!src.includes("smoothstep(")) return src; const i = src.indexOf("precision highp float;") + 1 || src.indexOf("precision mediump float;") + 1, j = src.indexOf("\n", i) + 1; return src.slice(0, j) + LISSE + "\n" + src.slice(j).replace(/smoothstep\(/g, "lisse("); };

// Sans carte graphique, c'est le processeur qui dessine, mille fois plus lentement. On le sait à son nom, avant d'ouvrir le vrai tableau : lui ne lisse pas les bords.
const sansCarte = () => { try { const g = new OffscreenCanvas(1, 1).getContext("webgl2", { antialias: false, depth: false }), e = g.getExtension("WEBGL_debug_renderer_info"), n = g.getParameter(e ? e.UNMASKED_RENDERER_WEBGL : g.RENDERER); g.getExtension("WEBGL_lose_context")?.loseContext(); return /swiftshader|basic render|llvmpipe|softpipe|software|warp/i.test(n); } catch { return false; } };

const LENT = Math.max(1, Math.min(1.25, globalThis.devicePixelRatio || 1));      // la finesse, sans carte graphique

/** kit : null pour le plan des urgences, d'un seul tenant ; sinon les salles du jeu, que l'on pose avec layout. */
export async function createGL(canvas, base, ver = "", kit = false) {
  const lent = sansCarte(), gl = canvas.getContext("webgl2", { antialias: !lent, alpha: false, depth: true, stencil: true, powerPreference: "high-performance" });
  if (!gl) return null;
  // Les nuanceurs partent tous ensemble à la compilation ; on ne demande leur état qu'une fois prêts, sinon la page attendrait chacun à son tour.
  const souffle = (ms = 0) => new Promise((r) => setTimeout(r, ms)), khr = gl.getExtension("KHR_parallel_shader_compile"), pret = (P) => !khr || gl.isContextLost() || gl.getProgramParameter(P.p, khr.COMPLETION_STATUS_KHR);
  const prog = (vs, fs) => { const p = gl.createProgram(), s = [[gl.VERTEX_SHADER, vs], [gl.FRAGMENT_SHADER, fs]].map(([type, src]) => { const s = gl.createShader(type); gl.shaderSource(s, lisser(src)); gl.compileShader(s); gl.attachShader(p, s); return s; }); gl.linkProgram(p); return { p, s, u: null }; };
  const relire = (P) => {
    const { p, s } = P; if (!gl.getProgramParameter(p, gl.LINK_STATUS) && !gl.isContextLost()) throw new Error(s.map((q) => gl.getShaderInfoLog(q)).join("") + gl.getProgramInfoLog(p));
    P.u = {}; for (let i = 0, n = gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS) || 0; i < n; i++) { const nm = gl.getActiveUniform(p, i).name; P.u[nm] = gl.getUniformLocation(p, nm); }
  };
  const pSet = prog(VS_SET, FS_SET), pScr = prog(VS_SCR, FS_SCR), pM = prog(VS_M, FS_M(false)), pF = prog(VS_M, FS_M(true)), pS = prog(VS_S, FS_S(false)), pP = prog(VS_P, FS_P(false));
  const pV = kit && prog(VS_V, FS_V), pVS = kit && prog(VS_VS, FS_VS), pT = kit && prog(VS_T, FS_T);
  let pC = null, pSt = null, pPt = null, pD = null; const tisseurs = () => { if (!pC) { pC = prog(VS_C, FS_C); pSt = prog(VS_S, FS_S(true)); pPt = prog(VS_P, FS_P(true)); if (lent) pD = prog(VS_D, FS_D); } return [pC, pSt, pPt, pD].filter(Boolean); }, tissable = () => { const l = tisseurs(); if (pPt.u) return true; if (!l.every(pret)) return false; l.forEach(relire); return true; }; if (lent) tisseurs();
  // L'ouvrier : il déplie les maillages au départ, puis fait les rondeurs, un morceau à la fois. Muet vingt secondes, on se passe de lui.
  const attendus = new Map(); let ouvrier = null, nt = 0; const panne = () => { ouvrier = null; for (const { non } of attendus.values()) non(); attendus.clear(); };
  try { ouvrier = new Worker(new URL("./relief.js" + ver, import.meta.url), { type: "module" }); ouvrier.onerror = panne; ouvrier.onmessage = ({ data: d }) => { const q = attendus.get(d.id); attendus.delete(d.id); d.rate ? q?.non() : q?.oui(d.r); }; } catch {}
  const confier = async (faire, d, ici) => { if (ouvrier) try { return await new Promise((oui, non) => { attendus.set(++nt, { oui, non }); ouvrier.postMessage({ id: nt, faire, ...d }); setTimeout(non, 20000); }); } catch {} await souffle(); return borner(ici(d), 9e4); };
  const json = (n) => prendre(base + n + ver).then((r) => r.json()), brut = (n) => prendre(base + n + ver).then((r) => r.blob()), mailles = async (nom, m, w, lot, ech) => { const [meta, blob] = await Promise.all([m, brut(nom)]); return confier("lire", { blob, nv: meta.verts, ni: meta.indices, w, lot, ech }, lire); };
  const jm = json(kit ? "kit.json" : "set.json"), jl = json("models.json"), jv = kit && json("ville.json");
  const [meta, sbuf, lib, buf, limg, vmeta, vb0] = await Promise.all([jm, mailles(kit ? "kit.bin.gz" : "set.bin.gz", jm, 4, "k", [.02, .02, .0025]), jl, mailles("models.bin.gz", jl, 2), bitmap(base + (kit ? "kit.webp" : "light.webp") + ver), jv, kit && Promise.all([jv, brut("ville.bin.gz")]).then(([meta, blob]) => confier("ville", { blob, meta, lot: "v", ech: [.02, .02, .02] }, lireVille))]);
  if (kit) vmeta.decor.models = vb0.models;
  const P0 = [pSet, pScr, pM, pF, pS, pP, pV, pVS, pT, ...(lent ? tisseurs() : [])].filter(Boolean); for (const t = performance.now(); !P0.every(pret) && performance.now() - t < 2e4;) await souffle(8); for (const P of P0) { relire(P); await souffle(); }
  if (!kit) meta.mods = { tout: { parts: meta.parts, light: meta.light, uv: [0, 0, 1, 1] } };

  // Le décor : un tampon, des morceaux qu'on saute quand ils sont hors de l'écran ; la lumière des sols.
  const nbs = meta.verts * 20, fixe = (som, idx) => {
    const vao = gl.createVertexArray(), vb = gl.createBuffer(), ib = gl.createBuffer(); gl.bindVertexArray(vao); gl.bindBuffer(gl.ARRAY_BUFFER, vb); gl.bufferData(gl.ARRAY_BUFFER, som, gl.STATIC_DRAW); gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, ib); gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, idx, gl.STATIC_DRAW);
    for (const [i, n, t, norm, o] of [[0, 3, gl.SHORT, false, 0], [1, 2, gl.UNSIGNED_BYTE, false, 6], [2, 4, gl.BYTE, true, 8], [3, 4, gl.UNSIGNED_BYTE, true, 12], [4, 4, gl.UNSIGNED_BYTE, true, 16]]) { gl.enableVertexAttribArray(i); gl.vertexAttribPointer(i, n, t, norm, 20, o); } gl.bindVertexArray(null); return { vao, vb, ib };
  }, boite = (q) => { const [x0, y0, x1, y1, z] = q.b; q.u = [(x0 - y1) * .8660254, (x0 + y0) / 2 - z, (x1 - y0) * .8660254, (x1 + y1) / 2 + 1.4]; return q; }, sv = fixe(new Uint8Array(sbuf, 0, nbs), new Uint8Array(sbuf, nbs, meta.indices * 4)).vao;
  // Les murs du jeu (jeu/murs.js) : calculés pour ce plan-là, envoyés d'un coup la première fois qu'on les dessine ; ceux du plan d'avant s'en vont.
  let murs = null; const modele = (m) => { if (typeof m === "string") return meta.mods[m]; if (murs?.lot !== m.lot) { if (murs) { gl.deleteVertexArray(murs.vao); gl.deleteBuffer(murs.vb); gl.deleteBuffer(murs.ib); } murs = { lot: m.lot, ...fixe(new Uint8Array(m.lot.buf), m.lot.idx) }; } for (const q of m.parts) if (!q.u) boite(q); return m; };
  for (const k of Object.values(meta.mods)) k.parts.forEach(boite);
  await souffle(); const lt = gl.createTexture(); gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, lt); gl.pixelStorei(gl.UNPACK_COLORSPACE_CONVERSION_WEBGL, gl.NONE); let li = limg; const mx = gl.getParameter(gl.MAX_TEXTURE_SIZE); { const k = mx / Math.max(li.width, li.height); if (k < 1) li = await createImageBitmap(limg, { resizeWidth: Math.floor(limg.width * k), resizeHeight: Math.floor(limg.height * k), resizeQuality: "high" }); }      // beaucoup de téléphones s'arrêtent à 8192, dans les deux sens : au-delà la texture est refusée et tous les sols sont noirs
  // Par bandes, puis on attend que la carte ait tout reçu : d'un bloc, la page resterait figée jusqu'au dernier octet.
  gl.texStorage2D(gl.TEXTURE_2D, kit ? 3 : Math.floor(Math.log2(Math.max(li.width, li.height))) + 1, gl.RGBA8, li.width, li.height); { while (gl.getError() && !gl.isContextLost()); const T = [0, 0]; for (let y = 0, n = 0; y < li.height; y += 256, n++) {      // deux façons de couper une bande, la même image au bout : Safari préfère la seconde, les autres la première ; on essaie chacune, puis on garde la plus rapide. Firefox refuse la première ailleurs qu'en haut de la texture, et repasse par un chemin lent : on l'essaie donc sur la deuxième bande
    const h = Math.min(256, li.height - y), k = n < 2 ? 1 - n : +(T[1] < T[0]), t = performance.now(), b = k ? null : await borner(createImageBitmap(li, 0, y, li.width, h), 8000).catch(() => { T[0] = 1e9; }); if (!b) { gl.pixelStorei(gl.UNPACK_SKIP_ROWS, y); gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, y, li.width, h, gl.RGBA, gl.UNSIGNED_BYTE, li); gl.pixelStorei(gl.UNPACK_SKIP_ROWS, 0); } else { gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, y, gl.RGBA, gl.UNSIGNED_BYTE, b); b.close(); } if (T[k] < 1e9) T[k] = performance.now() - t; if (n === 1 && gl.getError()) { T[0] = 1e9; y -= 256; } await souffle();
  } } li.close();
  { const f = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0); gl.flush(); for (const t = performance.now(); !gl.isContextLost() && gl.clientWaitSync(f, gl.SYNC_FLUSH_COMMANDS_BIT, 0) === gl.TIMEOUT_EXPIRED && performance.now() - t < 5e3;) await souffle(8); gl.deleteSync(f); }
  if (kit) gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAX_LEVEL, 2); gl.generateMipmap(gl.TEXTURE_2D); for (const [k, v] of [[gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D, k, v);
  const ev = gl.createVertexArray();

  // Les rondeurs, demandées à l'ouvrier.
  const fins = new Map(), attend = new Set(); let plein = 0; const rond = (d) => { attend.delete(d.cle); plein += d.som.length + d.idx.byteLength; fins.set(d.cle, { ...fixe(d.som, d.idx), f: d.f, t: d.t }); };
  await souffle();
  /** Le morceau arrondi, s'il est prêt ; sinon le demande, deux à la fois, et rend null. */
  const fin = (lot, a, f, b, t) => { const cle = lot + a, q = fins.get(cle); if (q) return q; if (ouvrier && f && plein < PLEIN && attend.size < 2 && !attend.has(cle)) { attend.add(cle); new Promise((oui, non) => { attendus.set(++nt, { oui, non }); ouvrier.postMessage({ id: nt, faire: "rond", lot, cle, a, f, b, t, tol: FLECHE }); }).then(rond, () => {}); } return null; };

  // Les modèles : un tampon par bibliothèque, un VAO par modèle.
  const rb = gl.createBuffer(), inst = new Float32Array(16384), models = {}; gl.bindVertexArray(null); gl.bindBuffer(gl.ARRAY_BUFFER, rb); gl.bufferData(gl.ARRAY_BUFFER, inst.byteLength, gl.DYNAMIC_DRAW);
  /** Les os dont un modèle se sert, et la boîte de ce que chacun porte : [os, centre, demi-taille]. */
  const osDe = (m) => {
    if (m.os) return m.os; const { S, P } = m.lotS, B = new Map(); for (let i = m.M0, n = i + m.nv; i < n; i++) for (const j of S[i * 20 + 14] ? [12, 13] : [12]) { const o = S[i * 20 + j]; let b = B.get(o); if (!b) B.set(o, (b = [1e9, 1e9, 1e9, -1e9, -1e9, -1e9])); for (let c = 0; c < 3; c++) { const v = P[i * 10 + c] * .01; if (v < b[c]) b[c] = v; if (v > b[c + 3]) b[c + 3] = v; } }
    return (m.os = [...B].map(([o, b]) => [o * 12, (b[0] + b[3]) / 2, (b[1] + b[4]) / 2, (b[2] + b[5]) / 2, (b[3] - b[0]) / 2, (b[4] - b[1]) / 2, (b[5] - b[2]) / 2]));
  };
  let nm = 0; const ajouter = (lib, buf) => {
    const vb = gl.createBuffer(), ib = gl.createBuffer(), nb = lib.verts * lib.stride, S = new Uint8Array(buf, 0, nb), I = new Uint16Array(buf, nb, lib.indices), P = new Int16Array(buf, 0, nb / 2), B = new Int8Array(buf, 0, nb), lot = { ib, w: 2, fin: lib.indices, faire: (M) => [[10, [11, 12, 13, 15, 16, 17, 18, 19]], [12, [11, 12, 13, 15]], [10, [12, 13]]].map(([j, cle]) => fondre(S, P, B, I, M[j], M[j + 1], M[0], 100, cle, cle.length < 5)), S, P }, place = lib.indices + Object.values(lib.models).reduce((a, M) => a + 2 * M[11] + M[13], 0); gl.bindBuffer(gl.ARRAY_BUFFER, vb); gl.bufferData(gl.ARRAY_BUFFER, S, gl.STATIC_DRAW); let k = 0;
    for (const [name, [v0, nv, ...q]] of Object.entries(lib.models)) {
      const vao = gl.createVertexArray(), o = v0 * lib.stride; gl.bindVertexArray(vao);
      gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, ib); if (!k++) { gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, place * 2, gl.STATIC_DRAW); gl.bufferSubData(gl.ELEMENT_ARRAY_BUFFER, 0, I); }
      gl.bindBuffer(gl.ARRAY_BUFFER, vb);
      for (let i = 0; i < 6; i++) gl.enableVertexAttribArray(i);
      gl.vertexAttribPointer(0, 3, gl.SHORT, false, 20, o); gl.vertexAttribPointer(1, 3, gl.BYTE, true, 20, o + 8); gl.vertexAttribPointer(2, 1, gl.UNSIGNED_BYTE, false, 20, o + 11);
      gl.vertexAttribPointer(3, 4, gl.UNSIGNED_BYTE, false, 20, o + 12); gl.vertexAttribPointer(4, 4, gl.UNSIGNED_BYTE, true, 20, o + 16); gl.vertexAttribDivisor(5, 1);
      models[name] = { id: ++nm, nom: name, nv, vao, l: [q.slice(0, 4), q.slice(4, 8), q.slice(8, 12), q.slice(8, 12), q.slice(8, 10)], lot, M: lib.models[name], M0: v0, lotS: lot, rows: [], at: [0, 0], sh: [0, 0], cnt: [0, 0] };
    }
    gl.bindVertexArray(null);
  };
  /** Le niveau le plus lointain d'un modèle : on le range à la suite des autres, puis on s'en sert. q : { lot, M, l }. */
  let repos = 0; const alleger = (q) => { const { lot, M } = q; if (!M.loin) { if (repos > 0) return; repos = 3; let a = lot.fin; const t = lot.faire(M); gl.bindVertexArray(null); gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, lot.ib); M.loin = t.map((i) => { gl.bufferSubData(gl.ELEMENT_ARRAY_BUFFER, a * lot.w, lot.w === 4 ? new Uint32Array(i) : new Uint16Array(i)); const d = [a, i.length]; a += i.length; return d; }); lot.fin = a; } q.l[3] = [...M.loin[0], ...M.loin[1]]; q.l[4] = M.loin[2]; q.M = null; };
  ajouter(lib, buf); await souffle();
  /* ---------- La ville ---------- */
  let ville = null, vbV, ibV, lotV; if (kit) {
    const D = vmeta.decor, A = vmeta.vivants, { vie, S, T } = vb0; ajouter(A, vie); Object.assign(lib.rigs, A.rigs); await souffle(); vbV = gl.createBuffer(); ibV = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, vbV); gl.bufferData(gl.ARRAY_BUFFER, S, gl.STATIC_DRAW);
    const P = new Int16Array(S.buffer, S.byteOffset, S.length >> 1), B = new Int8Array(S.buffer, S.byteOffset, S.length), L = Object.values(D.models); lotV = { ib: ibV, w: 4, fin: T.length, faire: (M) => [[10, [6, 7, 12, 13, 14, 15]], [12, [6, 7, 15]], [10, []]].map(([j, cle]) => fondre(S, P, B, T, M[j], M[j + 1], 0, 50, cle, cle.length < 5)) };
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, ibV); gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, (T.length + L.reduce((a, M) => a + 2 * M[11] + M[13], 0)) * 4, gl.STATIC_DRAW); gl.bufferSubData(gl.ELEMENT_ARRAY_BUFFER, 0, T); await souffle();
  }
  const som20 = (b) => { gl.bindBuffer(gl.ARRAY_BUFFER, b); for (const [i, n, t, norm, o] of [[0, 3, gl.SHORT, false, 0], [1, 2, gl.UNSIGNED_BYTE, false, 6], [2, 4, gl.BYTE, true, 8], [3, 4, gl.UNSIGNED_BYTE, true, 12], [4, 4, gl.UNSIGNED_BYTE, true, 16]]) { gl.enableVertexAttribArray(i); gl.vertexAttribPointer(i, n, t, norm, 20, o); } }, PAS = 11;
  const exemplaire = (ivb, i0) => { gl.bindBuffer(gl.ARRAY_BUFFER, ivb); for (const [i, k, t, norm, o] of [[5, 4, gl.FLOAT, false, 0], [6, 4, gl.FLOAT, false, 16], [7, 4, gl.UNSIGNED_BYTE, true, 32], [8, 4, gl.UNSIGNED_BYTE, true, 36], [9, 4, gl.UNSIGNED_BYTE, true, 40]]) { gl.enableVertexAttribArray(i); gl.vertexAttribPointer(i, k, t, norm, PAS * 4, i0 * PAS * 4 + o); gl.vertexAttribDivisor(i, 1); } };
  const poser = (V) => {
    if (ville) { for (const v of ville.vaos) gl.deleteVertexArray(v); for (const b of ville.bufs) gl.deleteBuffer(b); } ville = null; if (!V) return;
    const par = new Map(); for (const q of V.objets) { let l = par.get(q.m); if (!l) par.set(q.m, (l = [])); l.push(q); }
    const N = V.objets.length, src = new Float32Array(N * PAS), oct = new Uint8Array(src.buffer), out = new Float32Array(N * PAS), box = new Float32Array(N * 4), ivb = gl.createBuffer(), groupes = [], vaos = [], tvb = gl.createBuffer(), tib = gl.createBuffer(); let n = 0;
    gl.bindBuffer(gl.ARRAY_BUFFER, ivb); gl.bufferData(gl.ARRAY_BUFFER, out.byteLength, gl.DYNAMIC_DRAW);
    for (const [m, l] of par) {
      const M = vmeta.decor.models[m]; if (!M) throw new Error("modèle de ville inconnu : " + m); const bb = M[14], i0 = n;
      for (const q of l) {
        const o = n * PAS, s = q.s ?? 1, c = Math.cos(q.h || 0), d = Math.sin(q.h || 0), sx = q.sx ?? 1; src.set([q.x, q.y, q.z || 0, s, Math.abs(c) < 1e-9 ? 0 : c, Math.abs(d) < 1e-9 ? 0 : d, q.r ?? 0, q.zs ?? .08], o); [q.c0 || "#FFFFFF", q.c1 || "#FFFFFF", q.c2 || "#FFFFFF"].forEach((h, k) => { for (let j = 0; j < 3; j++) oct[o * 4 + 32 + k * 4 + j] = parseInt(h.slice(1 + 2 * j, 3 + 2 * j), 16); oct[o * 4 + 35 + k * 4] = Math.round(128 * sx); });
        let u0 = 1e9, u1 = -1e9, v0 = 1e9, v1 = -1e9; for (const x of [bb[0], bb[2]]) for (const y of [bb[1], bb[3]]) { const X = q.x + s * (c * x * sx - d * y), Y = q.y + s * (d * x * sx + c * y), u = (X - Y) * .8660254, v = (X + Y) / 2 - (q.z || 0); u0 = Math.min(u0, u); u1 = Math.max(u1, u); v0 = Math.min(v0, v); v1 = Math.max(v1, v); } box.set([u0, v0 - bb[4] * s, u1 + bb[4] * s * 1.05, v1], n * 4); n++;      // l'ombre portée va vers la droite
      }
      const vao = gl.createVertexArray(); vaos.push(vao); gl.bindVertexArray(vao); som20(vbV); gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, ibV); gl.bindBuffer(gl.ARRAY_BUFFER, ivb);
      exemplaire(ivb, i0);
      groupes.push({ vao, i0, n: l.length, vus: 0, ombre: l[0].ombre !== false, rond: M[15], h: bb[4], l: [M.slice(2, 6), M.slice(6, 10), M.slice(10, 14), M.slice(10, 14), M.slice(10, 12)], lot: lotV, M });
    }
    const tv = gl.createVertexArray(); vaos.push(tv); gl.bindVertexArray(tv); gl.bindBuffer(gl.ARRAY_BUFFER, tvb); gl.bufferData(gl.ARRAY_BUFFER, V.terrain.buf, gl.STATIC_DRAW); som20(tvb); gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, tib); gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, V.terrain.idx, gl.STATIC_DRAW); gl.bindVertexArray(null);
    ville = { V, src, out, box, ivb, groupes, vaos, bufs: [ivb, tvb, tib], tv, nt: V.terrain.idx.length, nk: V.terrain.traits, vu: "" };
  };
  /** Ce qui est à l'écran, modèle par modèle ; rien à refaire tant que la caméra ne bouge pas. */
  const trierVille = (a0, a1, b0, b1) => {
    const cle = a0 + "," + a1 + "," + b0; if (ville.vu === cle) return; ville.vu = cle; const { src, out, box } = ville; let fin = 0;
    for (const g of ville.groupes) { let k = g.i0; for (let i = g.i0; i < g.i0 + g.n; i++) { const j = i * 4; if (box[j] < a1 && box[j + 2] > a0 && box[j + 1] < b1 && box[j + 3] > b0) { out.set(src.subarray(i * PAS, i * PAS + PAS), k * PAS); k++; } } g.vus = k - g.i0; if (g.vus) fin = k; }
    gl.bindBuffer(gl.ARRAY_BUFFER, ville.ivb); if (fin) gl.bufferSubData(gl.ARRAY_BUFFER, 0, out, 0, fin * PAS);
  };
  const dessinerVille = (lod, trait, ombre, pres) => {      // ombre : les points par unité ; ce qui a moins de deux points de haut n'en porte pas
    for (const g of ville.groupes) {
      if (!g.vus || (ombre && (!g.ombre || g.h * ombre < 2))) continue;
      if (pres && !g.rond && g.fin === undefined) { const q = fin("v", ...g.l[0]); if (q) { g.fin = { vao: gl.createVertexArray(), f: q.f, t: q.t }; ville.vaos.push(g.fin.vao); gl.bindVertexArray(g.fin.vao); som20(q.vb); gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, q.ib); exemplaire(ville.ivb, g.i0); } }
      if (pres && g.fin) { gl.bindVertexArray(g.fin.vao); if (trait ? g.fin.t : g.fin.f) gl.drawElementsInstanced(gl.TRIANGLES, trait ? g.fin.t : g.fin.f, gl.UNSIGNED_INT, trait ? g.fin.f * 4 : 0, g.vus); continue; }
      if (lod > 2 && g.M) alleger(g); const q = g.l[lod], n = trait ? q[3] : q[1]; if (!n) continue; gl.bindVertexArray(g.vao); gl.drawElementsInstanced(gl.TRIANGLES, n, gl.UNSIGNED_INT, (trait ? q[2] : q[0]) * 4, g.vus); }
    if (ombre) return; gl.bindVertexArray(ville.tv); gl.vertexAttrib4f(5, 0, 0, 0, 2); gl.vertexAttrib4f(6, 1, 0, 0, 0); gl.vertexAttrib4f(7, 1, 1, 1, 128 / 255); if (trait) gl.drawElements(gl.TRIANGLES, ville.nk, gl.UNSIGNED_INT, (ville.nt - ville.nk) * 4); else gl.drawElements(gl.TRIANGLES, ville.nt - ville.nk, gl.UNSIGNED_INT, 0);
  };
  // La carte de ce qui est à l'abri : un point toutes les deux unités, les murs compris.
  const abri = kit && gl.createTexture(), couvrir = (R, [x0, y0, x1, y1]) => {
    const w = Math.ceil((x1 - x0) / 2), h = Math.ceil((y1 - y0) / 2), M = new Uint8Array(w * h); for (const [a, b, c, d] of R) { const i0 = Math.max(0, Math.floor((a - 10 - x0) / 2)), i1 = Math.min(w, Math.ceil((c + 2 - x0) / 2)); for (let j = Math.max(0, Math.floor((b - 10 - y0) / 2)); j < Math.min(h, Math.ceil((d + 2 - y0) / 2)); j++) M.fill(255, j * w + i0, j * w + i1); }
    gl.activeTexture(gl.TEXTURE3); gl.bindTexture(gl.TEXTURE_2D, abri); gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1); gl.texImage2D(gl.TEXTURE_2D, 0, gl.R8, w, h, 0, gl.RED, gl.UNSIGNED_BYTE, M); gl.pixelStorei(gl.UNPACK_ALIGNMENT, 4); for (const [k, v] of [[gl.TEXTURE_MIN_FILTER, gl.NEAREST], [gl.TEXTURE_MAG_FILTER, gl.NEAREST], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D, k, v);
  };
  // La table des nombres : une ligne par chose.
  const rows = new Float32Array(ROWW * MAXROWS * 4), rt = gl.createTexture();
  gl.activeTexture(gl.TEXTURE2); gl.bindTexture(gl.TEXTURE_2D, rt); gl.texStorage2D(gl.TEXTURE_2D, 1, gl.RGBA32F, ROWW, MAXROWS);
  for (const p of [gl.TEXTURE_MIN_FILTER, gl.TEXTURE_MAG_FILTER]) gl.texParameteri(gl.TEXTURE_2D, p, gl.NEAREST);

  /* ---------- Le décor : les salles et la ville ---------- */
  /** Le cadre d'une image : ce qu'elle montre, à quelle finesse. m : une marge, en points, pour ce dont le trait dépasse. */
  const cadrer = (G, cam, vw, vh, d, night, m = 0, dims = null) => {
    const a0 = (-m - cam.ox) / cam.k, a1 = (vw + m - cam.ox) / cam.k, b0 = (-m - cam.oy) / cam.k, b1 = (vh + m - cam.oy) / cam.k, seen = [], px = cam.k * d, lod = px < LOIN[1] ? 2 : px < LOIN[0] ? 1 : 0;
    for (const q of G.layout) if (!q.hide) { const M = modele(q.m), du = (q.x - q.y) * .8660254, dv = (q.x + q.y) / 2 - (q.z || 0); let l = null; for (const g of M.parts) { const u = g.u; if (u[2] + du > a0 && u[0] + du < a1 && u[3] + dv > b0 && u[1] + dv < b1) (l ??= []).push(g); } if (l) seen.push([q, M, l]); }
    // Les murs d'une salle s'éteignent avec elle.
    for (const [q, M] of seen) if (!M.hote) { if (q.in && !q.mod) q.dim = G.hall; } else q.dim = G.layout.find((z) => z.mod === M.hote)?.dim || 0;
    return { G, cam, vw, vh, d, night, dims, a0, a1, b0, b1, seen, px, lod, lp: px < TRES ? 3 : lod, lv: px < TRES ? 3 : px < 2.6 ? 2 : lod && 1, pres: G.riche && px >= PRES, ink: Math.max(.6, 1.25 / d, Math.min(1.7, .3 * cam.k)) + Math.max(0, Math.min(.6, (cam.k - 6) * .09)), inn: night[2] > .995 ? night : [1, .975, .93].map((v, i) => night[i] + (v - night[i]) * .86) };
  };
  const use = (P, { cam, vw, vh, night }) => { gl.useProgram(P.p); gl.uniform4f(P.u.uCam, cam.k, cam.ox, cam.oy, 0); gl.uniform2f(P.u.uView, vw, vh); if (P.u.uNight) gl.uniform3fv(P.u.uNight, night); };
  /** Les salles du cadre : les vitres ou le reste, le plein ou le trait. sauf : celles que la toile porte déjà. */
  const salles = (C, glass, trait, sauf = null) => {
    const { G, lod, pres, inn, night: out } = C, u = pSet.u, sn = G.snow; let lie = null;
    for (const s of C.seen) {
      const [q, M, l] = s; if (sauf?.has(q)) continue; let on = false; for (const g of l) if ((g.n === "glass") === glass && g.l[lod][1 + trait]) {
        if (!on) { on = true; if (!s[3]) { const dim = (C.dims ? C.dims.get(q) : q.dim) || 0, k = 1 - dim, n = q.in ? inn : out, kh = q.in ? G.hall : 0; s[3] = new Float32Array([q.x, q.y, q.z || 0, q.m === "tout" || q.m === "site" ? 14 : M.lot ? 1e6 : q.v ? -1 : 0, ...M.light, ...M.uv, ...(q.gap || [0, 0, 0, 0]), n[0], n[1], n[2], q.m === "site" ? sn : 0, k, k, 1 - dim * .8, 0, 1 - kh, 1 - kh, 1 - kh * .8, 0]); } gl.uniform4fv(u["uQ[0]"], s[3]); }
        const rond = pres && !M.lot && fin("k", g.l[0][0], g.l[0][1], g.l[0][0] + g.l[0][1], g.l[0][2]), vao = rond ? rond.vao : M.lot ? murs.vao : sv; if (vao !== lie) gl.bindVertexArray(lie = vao); const [i, f, t] = rond ? [0, rond.f, rond.t] : g.l[lod]; gl.drawElements(gl.TRIANGLES, trait ? t : f, gl.UNSIGNED_INT, (trait ? i + f : i) * 4);
      }
    }
  };
  /** Tout ce qui ne bouge pas, dans l'ordre : les salles, la ville et son trait, le trait des salles. */
  const decor = (C, avec, fond, sauf = null) => {
    const { G, ink, cam } = C, pied = 2 * ink / cam.k + .25, sn = G.snow;
    gl.enable(gl.CULL_FACE); gl.frontFace(gl.CW); gl.cullFace(gl.BACK); use(pSet, C); gl.uniform1i(pSet.u.uL, 0); gl.uniform1f(pSet.u.uPied, pied); gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, lt); gl.uniform1i(pSet.u.uInk, 0); salles(C, false, 0, sauf);
    if (avec) { const u = pV.u; trierVille(C.a0, C.a1, C.b0, C.b1); use(pV, C); gl.uniform1f(u.uT, C.temps ?? G.temps); gl.uniform1f(u.uPied, pied); gl.uniform1f(u.uSnow, sn); gl.uniform1f(u.uSec, Math.max(G.sec, ville.V.saison === "automne" ? .18 : 0)); gl.uniform1f(u.uHiver, ville.V.saison === "hiver" ? .55 : 0); gl.uniform1f(u.uPluie, G.pluie); gl.uniform4f(u.uBase, ...ville.V.bornes); gl.uniform3fv(u.uFond, fond); gl.uniform1i(u.uInk, 0); dessinerVille(C.lv, 0, 0, C.pres); gl.uniform1i(u.uInk, 1); gl.uniform1f(u.uPx, ink); gl.cullFace(gl.FRONT); dessinerVille(C.lv, 1, 0, C.pres); gl.cullFace(gl.BACK); use(pSet, C); gl.uniform1f(pSet.u.uPied, pied); }
    gl.uniform1i(pSet.u.uInk, 1); gl.uniform1f(pSet.u.uPx, ink); gl.cullFace(gl.FRONT); salles(C, false, 1, sauf); gl.disable(gl.CULL_FACE);
  };
  // Les ombres : une seule couche, même là où deux ombres se croisent.
  const ombrer = () => { gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA); gl.enable(gl.STENCIL_TEST); gl.stencilFunc(gl.EQUAL, 0, 255); gl.stencilOp(gl.KEEP, gl.KEEP, gl.INCR); gl.depthMask(false); };
  const noirVille = (G, nu) => (G.snow || G.pluie ? .15 : .24) * (.5 + .5 * nu);      // sous les nuages ou la lune, une ombre plus pâle
  const ombresVille = (C, nu) => { use(pVS, C); gl.uniform1f(pVS.u.uA, noirVille(C.G, nu)); gl.uniform4f(pVS.u.uBase, ...ville.V.bornes); gl.uniform1f(pVS.u.uT, C.temps ?? C.G.temps); dessinerVille(C.px < OMBRE ? 4 : Math.min(2, C.lv + 1), 0, C.px); };

  /* ---------- La toile ----------
     Quand l'appareil peine, le décor n'est plus redessiné à chaque image : il est peint une fois, un peu plus large que l'écran, couleurs et profondeur, et les gens
     viennent devant ou derrière comme avant. Vue droite : glisser la caméra ne fait que décaler la toile, zoomer l'étire le temps d'en peindre une autre. Peindre se
     fait carreau par carreau, quelques-uns par image, sur une toile de réserve ; elle prend la place de l'autre une fois finie. D'abord au point près,
     vite ; puis, dès que rien ne presse, deux fois plus fine ; l'une se fond dans l'autre. Le vent et l'eau s'y arrêtent : repeints par à-coups, les arbres sauteraient. La carte, la ville entière en petit, bouche les bords d'un grand geste. */
  const CARREAU = 256, FINE = 2, MARGE = .14, POIDS = 12e6, FONDU = 300; let devant = null, chantier = null, carte = null, libres = [], rythme = 2, dette = 0, tDer = 0, vu = null, vent = null, ancien = null;
  const jeter = (L) => { gl.deleteFramebuffer(L.fb); gl.deleteTexture(L.c); gl.deleteTexture(L.z); };
  const rendre = (L) => { if (!L) return; libres.push(L); if (libres.length > 1) jeter(libres.shift()); };
  const tisser = (w, h, f) => {      // w, h : en points de l'écran ; f : la finesse
    const wp = Math.round(w * f), hp = Math.round(h * f), i = libres.findIndex((q) => q.wp === wp && q.hp === hp); if (i >= 0) return libres.splice(i, 1)[0];
    const L = { wp, hp, fb: gl.createFramebuffer(), c: gl.createTexture(), z: gl.createTexture() }; gl.activeTexture(gl.TEXTURE4); gl.bindFramebuffer(gl.FRAMEBUFFER, L.fb);
    for (const [t, form, lin, ou] of [[L.c, gl.RGBA8, gl.LINEAR, gl.COLOR_ATTACHMENT0], [L.z, gl.DEPTH24_STENCIL8, gl.NEAREST, gl.DEPTH_STENCIL_ATTACHMENT]]) { gl.bindTexture(gl.TEXTURE_2D, t); gl.texStorage2D(gl.TEXTURE_2D, 1, form, wp, hp); for (const [k, v] of [[gl.TEXTURE_MIN_FILTER, lin], [gl.TEXTURE_MAG_FILTER, lin], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D, k, v); gl.framebufferTexture2D(gl.FRAMEBUFFER, ou, gl.TEXTURE_2D, t, 0); }
    gl.bindFramebuffer(gl.FRAMEBUFFER, null); return L;
  };
  /** Une toile à peindre. (x, y) : son coin, en points de l'écran au zoom k, compté depuis l'origine du monde. */
  const tendre = (G, k, x, y, w, h, f, night, cle, nu, fond) => {
    const L = tisser(w, h, f), pas = CARREAU / f, n = []; for (let j = 0; j < h; j += pas) for (let i = 0; i < w; i += pas) n.push([i, j, Math.min(pas, w - i), Math.min(pas, h - j)]);
    return Object.assign(L, { k, x, y, w: L.wp / f, h: L.hp / f, f, night: [...night], cle, nu, fond, reste: n, n: n.length, t: 0, lay: G.layout, ville, dims: new Map(G.layout.map((q) => [q, q.dim])), dedans: new Set(G.layout.filter((q) => !q.hide && !q.z)) });
  };
  const peindre = (G, L, n) => {
    if (!L.reste.length) return true; gl.bindFramebuffer(gl.FRAMEBUFFER, L.fb); gl.enable(gl.SCISSOR_TEST);
    while (n-- > 0 && L.reste.length) {
      const [x, y, w, h] = L.reste.pop(), X = Math.round(x * L.f), Y = Math.round((L.h - y - h) * L.f), w2 = Math.round(w * L.f), h2 = Math.round(h * L.f); gl.viewport(X, Y, w2, h2); gl.scissor(X, Y, w2, h2);
      gl.depthMask(true); gl.stencilMask(255); gl.disable(gl.BLEND); gl.disable(gl.STENCIL_TEST); gl.enable(gl.DEPTH_TEST); gl.depthFunc(gl.LEQUAL); gl.clearColor(...L.fond, 1); gl.clearDepth(1); gl.clearStencil(0); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT | gl.STENCIL_BUFFER_BIT);
      const C = cadrer(G, { k: L.k, ox: -L.x - x, oy: -L.y - y }, w, h, L.f, L.night, 4, L.dims); C.temps = vent ??= G.temps; C.seen = C.seen.filter(([q]) => L.dedans.has(q)); decor(C, true, L.fond);
      ombrer(); gl.blendFuncSeparate(gl.ONE, gl.ONE_MINUS_SRC_ALPHA, gl.ZERO, gl.ZERO); ombresVille(C, L.nu); gl.disable(gl.STENCIL_TEST); gl.disable(gl.BLEND); gl.depthMask(true);      // l'alpha retient où l'ombre est tombée
    }
    gl.disable(gl.SCISSOR_TEST); gl.bindFramebuffer(gl.FRAMEBUFFER, null); if (L.reste.length) return false; return true;
  };
  /** Où tombe la toile à l'écran : son coin, et combien de ses points font un point d'écran. */
  const place = (L, cam) => { const r = L.k / cam.k; return { r, x: L.x / r + cam.ox, y: L.y / r + cam.oy }; };
  const couvre = (L, cam, vw, vh) => { const p = place(L, cam); return p.x <= .01 && p.y <= .01 && p.x + L.w / p.r >= vw - .01 && p.y + L.h / p.r >= vh - .01; };
  const coller = (L, cam, vw, vh) => {
    const p = place(L, cam), x0 = Math.max(0, p.x), y0 = Math.max(0, p.y), x1 = Math.min(vw, p.x + L.w / p.r), y1 = Math.min(vh, p.y + L.h / p.r); if (x1 <= x0 || y1 <= y0) return;
    const U = (x) => (x - p.x) * p.r / L.w, V = (y) => 1 - (y - p.y) * p.r / L.h; gl.activeTexture(gl.TEXTURE4); gl.bindTexture(gl.TEXTURE_2D, L.c); gl.activeTexture(gl.TEXTURE5); gl.bindTexture(gl.TEXTURE_2D, L.z); gl.uniform4f(pC.u.uO, x0, y0, x1, y1); gl.uniform4f(pC.u.uS, U(x0), V(y0), U(x1), V(y1)); gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
  };
  /** Le décor de cette image, depuis la toile ; ce qu'il faut peindre pour la suite l'est un peu à chaque fois. */
  const deLaToile = (G, cam, vw, vh, d, night, nu, fond, cible = null) => {
    const now = performance.now(), dt = now - tDer; tDer = now;
    const cle = [G.snow, G.pluie, G.sec, Math.round(G.hall * 40), ...night.map((v) => Math.round(v * 100)), ...G.layout.map((q) => (q.hide || q.z ? "-" : Math.round((q.dim || 0) * 25)))].join(), bon = (L) => L && L.lay === G.layout && L.ville === ville; if (!bon(devant)) { rendre(ancien); rendre(devant); devant = ancien = null; } if (!bon(chantier)) { rendre(chantier); chantier = null; } if (!bon(carte)) { rendre(carte); carte = null; }
    // La caméra glisse : on peint d'avance du côté où elle va.
    const v = vu && vu.k === cam.k && dt < 1000 ? [vu.ox - cam.ox, vu.oy - cam.oy] : [0, 0], vite = Math.hypot(...v), mx = Math.ceil(vw * MARGE / 8) * 8, my = Math.ceil(vh * MARGE / 8) * 8, borne = Math.sqrt(POIDS / (vw + 2 * mx) / (vh + 2 * my)), F = Math.min(Math.max(d, FINE), borne), V = Math.min(d, borne); vu = cam;      // borne : pas plus de douze millions de points par toile
    const temps = (f) => 1.2 * (vw + 2 * mx) * (vh + 2 * my) * f * f / CARREAU / CARREAU / rythme;      // en images
    const neuve = (f, x = mx, y = my) => { const av = (v, m) => 4 * Math.round(Math.max(-m * .8, Math.min(m * .8, v * temps(f))) / 4); return tendre(G, cam.k, -cam.ox - x + av(v[0], x), -cam.oy - y + av(v[1], y), vw + 2 * x, vh + 2 * y, f, night, cle, nu, fond); };
    const petite = () => { const [x0, y0, x1, y1] = ville.V.bornes, m = 40, u0 = (x0 - y1) * .8660254 - m, u1 = (x1 - y0) * .8660254 + m, v0 = (x0 + y0) / 2 - 130, v1 = (x1 + y1) / 2 + m, k = Math.min(1400 / (u1 - u0), 900 / (v1 - v0)); return Object.assign(tendre(G, k, Math.floor(u0 * k), Math.floor(v0 * k), Math.ceil((u1 - u0) * k), Math.ceil((v1 - v0) * k), 1, night, cle, nu, fond), { carte: true }); };
    if (!carte) peindre(G, (carte = petite()), 1e9); if (!devant) { rendre(chantier); chantier = null; devant = neuve(V, 0, 0); peindre(G, devant, 1e9); }
    const r = devant.k / cam.k, ici = couvre(devant, cam, vw, vh), presse = !ici || devant.f * r < .95 * V, manque = G.layout.every((q) => !q.hide && !q.z) && carte.dedans.size < G.layout.length;      // manque : la carte date d'avant la pose des salles
    if (chantier && presse && !(chantier.carte && manque)) { const q = chantier.k / cam.k; if (chantier.carte || chantier.f > V || q < .75 || q > 1.33 || !couvre(chantier, cam, vw, vh) && chantier.reste.length > chantier.n / 2) { rendre(chantier); chantier = null; } }
    if (!chantier) {
      const f = vite * temps(F) < Math.min(mx, my) * .7 ? F : V, p = place(devant, cam), l = [v[0] * temps(f), v[1] * temps(f)], loin = Math.min(l[0] - p.x, l[1] - p.y, p.x + devant.w / r - vw - l[0], p.y + devant.h / r - vh - l[1]) < .15 * my;
      if (manque) chantier = petite(); else if (presse) chantier = neuve(V); else if (loin || devant.cle !== cle || Math.abs(r - 1) > 1e-6 || devant.f < f) chantier = neuve(f); else if (carte.cle !== cle) chantier = petite();
    }
    if (chantier) {      // plus de carreaux quand l'appareil a de la marge, ou quand il manque un bout d'image
      if (dt < 1000) rythme = Math.max(.34, Math.min(8, rythme * (dt > 55 ? .85 : dt < 36 ? 1.08 : 1))); dette += presse || manque ? Math.max(3, rythme) : rythme; const n = Math.floor(dette); dette -= n;
      if (n && peindre(G, chantier, n)) { if (chantier.carte) { rendre(carte); carte = chantier; } else { rendre(ancien); ancien = devant; ancien.t = now; devant = chantier; } chantier = null; }
    }
    gl.bindFramebuffer(gl.FRAMEBUFFER, cible); gl.viewport(0, 0, canvas.width, canvas.height); gl.useProgram(pC.p); gl.uniform2f(pC.u.uView, vw, vh); gl.uniform1i(pC.u.uC, 4); gl.uniform1i(pC.u.uZ, 5); gl.disable(gl.BLEND); gl.disable(gl.CULL_FACE); gl.disable(gl.STENCIL_TEST); gl.enable(gl.DEPTH_TEST); gl.depthFunc(gl.ALWAYS); gl.depthMask(true); gl.bindVertexArray(ev);
    const plein = couvre(devant, cam, vw, vh), a = ancien ? (now - ancien.t) / FONDU : 1; if (ancien && (a >= 1 || Math.abs(ancien.k / cam.k - 1) > .001 || !couvre(ancien, cam, vw, vh))) { rendre(ancien); ancien = null; }
    const net = plein && !ancien, poser_ = () => { if (!plein) coller(carte, cam, vw, vh); if (ancien) { coller(ancien, cam, vw, vh); gl.enable(gl.BLEND); gl.blendColor(0, 0, 0, a); gl.blendFunc(gl.CONSTANT_ALPHA, gl.ONE_MINUS_CONSTANT_ALPHA); } coller(devant, cam, vw, vh); gl.disable(gl.BLEND); }; if (!cible) poser_(); gl.depthFunc(gl.LEQUAL);
    const p = place(devant, cam), kx = p.r / devant.w / d, ky = p.r / devant.h / d, masque = [kx, ky, -p.x * p.r / devant.w, 1 - (vh - p.y) * p.r / devant.h]; return Object.assign((P) => { gl.activeTexture(gl.TEXTURE4); gl.bindTexture(gl.TEXTURE_2D, devant.c); gl.activeTexture(gl.TEXTURE5); gl.bindTexture(gl.TEXTURE_2D, devant.z); gl.uniform1i(P.u.uC, 4); gl.uniform4f(P.u.uQ, ...masque); }, { net, toile: devant, poser: () => { gl.depthFunc(gl.ALWAYS); poser_(); gl.depthFunc(gl.LEQUAL); } });
  };

  /* ---------- D'un instant à l'autre ----------
     Une prise : les lignes et les modèles d'un instant. Les lignes n'ont pas de nom ; apparier retrouve, pour chacune, celle qu'elle était à la prise d'avant : même
     modèle, au plus près, de mêmes couleurs. cle : son modèle ; nb : ses os ; tl : sa taille ; de : sa ligne d'avant, -1 si elle vient d'arriver. */
  const photographier = (q) => {
    const N = nrow; q ??= { rows: new Float32Array(rows.length), cle: new Int32Array(MAXROWS), nb: new Uint8Array(MAXROWS), tl: new Float32Array(MAXROWS), de: new Int32Array(MAXROWS) }; q.n = N; q.rows.set(rows.subarray(0, N * ROWW * 4)); q.cle.fill(0, 0, N); q.nb.fill(0, 0, N); q.tl.fill(1, 0, N);
    for (const M of used) { let nb = 0, tl = 1; for (const l of osDe(M)) { nb = Math.max(nb, l[0] / 12 + 1); tl = Math.max(tl, l[4] + Math.abs(l[1]), l[5] + Math.abs(l[2]), l[6]); } for (const r0 of M.rows) { const r = r0 < 0 ? -1 - r0 : r0; if (!q.cle[r] || M.nom === "head") q.cle[r] = M.id; if (nb > q.nb[r]) q.nb[r] = nb; if (tl > q.tl[r]) q.tl[r] = tl; } } return q;
  };
  const apparier = (A, B) => {
    const par = new Map(), S = ROWW * 4, a = A.rows, b = B.rows; for (let i = 0; i < A.n; i++) { const l = par.get(A.cle[i]); if (l) l.push(i); else par.set(A.cle[i], [i]); }
    for (let i = 0; i < B.n; i++) { B.de[i] = -1; const l = par.get(B.cle[i]), o = i * S; if (!l || !B.cle[i]) continue; let m = B.tl[i] > 12 ? 30 : 12; for (const j of l) { const p = j * S; let d = Math.abs(a[p + 3] - b[o + 3]); if (d >= m) continue; d += Math.abs(a[p + 7] - b[o + 7]) + Math.abs(a[p + 11] - b[o + 11]); if (d >= m) continue; for (let c = 192; c < 208; c++) d += Math.abs(a[p + c] - b[o + c]); if (d < m) { m = d; B.de[i] = j; } } }
  };

  /* ---------- La retouche ----------
     Sans carte graphique, ce sont les gens qui coûtent : des centaines de milliers de triangles par image, alors que presque personne ne bouge. L'image d'avant reste donc
     dans un tampon à nous (vive), couleurs et profondeur. Qui a bougé de moins d'un tiers de pixel est redonné tel qu'il a été peint (figer). L'écran est découpé en carreaux ; chacun a une empreinte, faite de tout ce qui y passe.
     Même empreinte : on n'y touche pas. Sinon le décor y est remis, et ceux qui le croisent redessinés, sans déborder (le pochoir : 128, ce qui ne change pas). La caméra
     glisse d'un nombre entier de pixels : le tampon glisse avec elle. Un zoom, une toile neuve : tout est refait. */
  const CASE = 16; let vive = null, autre = null, etat = null, peints = null, bufD = null, vaoD = null, boites = new Int16Array(65536), hl = new Int32Array(MAXROWS), hv = new Int32Array(MAXROWS), tour = 0;
  const tampon = (w, h) => { const L = { w, h, fb: gl.createFramebuffer(), c: gl.createRenderbuffer(), z: gl.createRenderbuffer() }; gl.bindFramebuffer(gl.FRAMEBUFFER, L.fb); for (const [r, f, ou] of [[L.c, gl.RGBA8, gl.COLOR_ATTACHMENT0], [L.z, gl.DEPTH24_STENCIL8, gl.DEPTH_STENCIL_ATTACHMENT]]) { gl.bindRenderbuffer(gl.RENDERBUFFER, r); gl.renderbufferStorage(gl.RENDERBUFFER, f, w, h); gl.framebufferRenderbuffer(gl.FRAMEBUFFER, ou, gl.RENDERBUFFER, r); } gl.bindFramebuffer(gl.FRAMEBUFFER, null); return L; };
  const defaire = (L) => { if (L) { gl.deleteFramebuffer(L.fb); gl.deleteRenderbuffer(L.c); gl.deleteRenderbuffer(L.z); } };
  const copier = (de, vers, dx, dy, quoi) => { const { w, h } = de, x0 = Math.max(0, dx), x1 = Math.min(w, w + dx), y0 = Math.max(0, -dy), y1 = Math.min(h, h - dy); gl.bindFramebuffer(gl.READ_FRAMEBUFFER, de.fb); gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, vers ? vers.fb : null); gl.blitFramebuffer(x0 - dx, y0 + dy, x1 - dx, y1 + dy, x0, y0, x1, y1, quoi, gl.NEAREST); };      // dy vers le bas de l'écran
  /** L'empreinte de chaque carreau pour cette image, et la liste de ceux à refaire. Rend null s'il n'y en a aucun. */
  const relever = (C, garnir, tout) => {
    const { cam, d } = C, e = cam.k * d, X0 = Math.round(cam.ox * d), Y0 = Math.round(cam.oy * d), w = canvas.width, h = canvas.height, i0 = Math.floor(-X0 / CASE), j0 = Math.floor(-Y0 / CASE), nx = Math.floor((w - 1 - X0) / CASE) - i0 + 1, ny = Math.floor((h - 1 - Y0) / CASE) - j0 + 1, T = new Int32Array(nx * ny), m = Math.ceil(C.ink * d) + 2; tour++;
    let b = 0; const dans = (u0, v0, u1, v1) => { if (b + 4 > boites.length) { const q = new Int16Array(2 * boites.length); q.set(boites); boites = q; } boites[b] = Math.max(0, Math.floor((u0 * e - m) / CASE) - i0); boites[b + 1] = Math.max(0, Math.floor((v0 * e - m) / CASE) - j0); boites[b + 2] = Math.min(nx - 1, Math.floor((u1 * e + m) / CASE) - i0); boites[b + 3] = Math.min(ny - 1, Math.floor((v1 * e + m) / CASE) - j0); b += 4; };
    const poinconner = (a, k) => { k ^= k >>> 15; k = Math.imul(k, 0x2c1b3c6d); k ^= k >>> 12; k = Math.imul(k, 0x297a2d39); k ^= k >>> 15; for (; a < b; a += 4) for (let y = boites[a + 1]; y <= boites[a + 3]; y++) for (let x = boites[a]; x <= boites[a + 2]; x++) T[y * nx + x] += k; };
    for (const M of used) { const os = osDe(M); for (const r0 of M.rows) {
      const r = r0 < 0 ? -1 - r0 : r0, o = r * ROWW * 4, deb = b; if (hv[r] !== tour) { hv[r] = tour; let k = 7; for (let i = o + 192; i < o + 226; i++) k = Math.imul(k ^ Math.round(rows[i] * 96), 16777619); for (let i = o + 227; i < o + 236; i++) k = Math.imul(k ^ Math.round(rows[i] * 32), 16777619); hl[r] = k; }
      let k = Math.imul(hl[r] ^ M.id * 2 + (r0 < 0), 16777619); const fz = rows[o + 226];
      for (const [q, cx, cy, cz, ex, ey, ez] of os) {
        const p = o + q, a0 = rows[p], a1 = rows[p + 1], a2 = rows[p + 2], a3 = rows[p + 3], b0 = rows[p + 4], b1 = rows[p + 5], b2 = rows[p + 6], b3 = rows[p + 7], c0 = rows[p + 8], c1 = rows[p + 9], c2 = rows[p + 10], c3 = rows[p + 11];
        const x = a0 * cx + a1 * cy + a2 * cz + a3, y = b0 * cx + b1 * cy + b2 * cz + b3, z = c0 * cx + c1 * cy + c2 * cz + c3, u = (x - y) * .8660254, v = (x + y) / 2 - z, hu = (Math.abs(a0 - b0) * ex + Math.abs(a1 - b1) * ey + Math.abs(a2 - b2) * ez) * .8660254, hh = Math.abs((a0 + b0) / 2 - c0) * ex + Math.abs((a1 + b1) / 2 - c1) * ey + Math.abs((a2 + b2) / 2 - c2) * ez;
        dans(u - hu, v - hh, u + hu, v + hh); if (r0 >= 0) { const hz = Math.abs(c0) * ex + Math.abs(c1) * ey + Math.abs(c2) * ez, s0 = Math.max(0, z - fz - hz), s1 = Math.max(0, z - fz + hz); dans(u - hu + 1.055 * s0 - .5 * hz, v - hh + .814 * s0 - hz, u + hu + 1.055 * s1, v + hh + .814 * s1); }      // le morceau, puis son ombre au sol
        for (let i = p; i < p + 12; i++) k = Math.imul(k ^ Math.round(rows[i] * 512), 16777619);
      }
      poinconner(deb, k);
    } }
    const mettre = (u0, v0, u1, v1, k) => { const a = b; dans(u0, v0, u1, v1); poinconner(a, k); b = a; };
    const mele = (l, f) => { let k = 11; for (const v of l) k = Math.imul(k ^ Math.round(v * f), 16777619); return k; };
    for (const [i, [x, y, z, a, h, t, D]] of scr.entries()) { const r = Math.abs(a) / 2, u = (x - y) * .8660254, v = (x + y) / 2 - z; mettre(u - r, v - h - r, u + r, v + r, mele([x, y, t, a, D[1] || 0, D[2] || 0, D[3] || 0, Math.floor((D[0] || 0) * 10 + i * .37) / 8], 8)); }      // un écran vit à dix images par seconde, chacun à son tour
    for (const [x, y, z, a, h, c, s, rgb, f, air = 0] of pools) { const r = Math.max(a, h) * 1.42, u = (x - y) * .8660254, v = (x + y) / 2 - z; mettre(u - r, v - r, u + r, v + r, mele([x * 4, y * 4, z, a, h, c * 8, s * 8, ...rgb.map((q) => q * 12), f, air], 8)); }
    const E = etat, dx = E ? X0 - E.X0 : 0, dy = E ? Y0 - E.Y0 : 0, bouge = dx || dy, sale = new Uint8Array(nx * ny), R = []; let n = 0;
    for (let y = 0; y < ny; y++) for (let x = 0, de = -1; x <= nx; x++) {
      let s = false; if (x < nx) { s = tout; if (!s) { const a = x + i0 - E.i0, c = y + j0 - E.j0; s = a < 0 || c < 0 || a >= E.nx || c >= E.ny || E.T[c * E.nx + a] !== T[y * nx + x]; if (!s && bouge) { const x0 = Math.max(0, (x + i0) * CASE + X0) - dx, x1 = Math.min(w, (x + i0 + 1) * CASE + X0) - dx, y0 = Math.max(0, (y + j0) * CASE + Y0) - dy, y1 = Math.min(h, (y + j0 + 1) * CASE + Y0) - dy; s = x0 < 0 || y0 < 0 || x1 > w || y1 > h; } } if (s) { sale[y * nx + x] = 1; n++; } }
      if (s && de < 0) de = x; else if (!s && de >= 0) { R.push(Math.max(0, (de + i0) * CASE + X0), Math.max(0, (y + j0) * CASE + Y0), Math.min(w, (x + i0) * CASE + X0), Math.min(h, (y + j0 + 1) * CASE + Y0)); de = -1; }
    }
    etat = { X0, Y0, i0, j0, nx, ny, T, k: cam.k, toile: garnir.toile, net: garnir.net, night: C.night, hall: C.G.hall };
    b = 0; for (const M of used) M.vus = M.rows.filter((r) => { const f = b + 4 * M.os.length * (r < 0 ? 1 : 2); let a = b; b = f; for (; a < f; a += 4) for (let y = boites[a + 1]; y <= boites[a + 3]; y++) for (let x = boites[a]; x <= boites[a + 2]; x++) if (sale[y * nx + x]) return true; return false; });
    return { R, n, dx, dy, part: n / (nx * ny) };
  };
  /** Ce qui n'a pas bougé d'un tiers de pixel depuis qu'on l'a peint reprend ses nombres d'alors ; on retient ce qui sera peint. */
  const figer = (e) => {
    const q = photographier(peints?.[1]), A = peints?.[0]; if (A) { apparier(A, q); for (let i = 0; i < q.n; i++) { const j = q.de[i]; if (j < 0) continue; const o = i * ROWW * 4, p = j * ROWW * 4, B = A.rows; let ok = true; for (let c = 0; ok && c < q.nb[i] * 12; c++) if (Math.abs(rows[o + c] - B[p + c]) * ((c & 3) === 3 ? 1 : q.tl[i]) * e > .33) ok = false; if (ok) { rows.set(B.subarray(p, p + q.nb[i] * 12), o); q.rows.set(B.subarray(p, p + q.nb[i] * 12), o); } } }
    peints = [q, A];
  };
  const pochoir = () => { gl.enable(gl.STENCIL_TEST); gl.stencilFunc(gl.EQUAL, 0, 128); gl.stencilOp(gl.KEEP, gl.KEEP, gl.KEEP); };
  /** Prépare le tampon : ce qui reste, ce qui est à refaire. Rend faux si l'image est la même qu'avant. */
  const retoucher = (C, garnir, tout, fond) => {
    tout ||= !etat || etat.k !== C.cam.k || etat.toile !== garnir.toile || !etat.net || !garnir.net || Math.abs(etat.hall - C.G.hall) > .004 || etat.night.some((v, i) => Math.abs(v - C.night[i]) > .004); if (!tout && Math.abs(Math.round(C.cam.ox * C.d) - etat.X0) > canvas.width * .7) tout = true;
    figer(C.cam.k * C.d); const q = relever(C, garnir, tout); if (!tout && (q.dx || q.dy)) { copier(vive, autre, q.dx, q.dy, gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT); [vive, autre] = [autre, vive]; } else if (!q.n) return false; gl.bindFramebuffer(gl.FRAMEBUFFER, vive.fb);
    gl.clearStencil(tout ? 0 : 128); gl.clear(tout ? gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT | gl.STENCIL_BUFFER_BIT : gl.STENCIL_BUFFER_BIT); if (!garnir.net) { gl.disable(gl.STENCIL_TEST); garnir.poser(); return q; } if (!q.n) return q;
    if (!bufD) { bufD = gl.createBuffer(); vaoD = gl.createVertexArray(); gl.bindVertexArray(vaoD); gl.bindBuffer(gl.ARRAY_BUFFER, bufD); gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 4, gl.FLOAT, false, 0, 0); gl.vertexAttribDivisor(0, 1); }
    gl.bindVertexArray(vaoD); gl.bindBuffer(gl.ARRAY_BUFFER, bufD); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(q.R), gl.STREAM_DRAW); gl.useProgram(pD.p); garnir(pD); gl.uniform1i(pD.u.uZ, 5); gl.uniform2f(pD.u.uView, canvas.width, canvas.height); gl.enable(gl.STENCIL_TEST); gl.stencilFunc(gl.ALWAYS, 0, 255); gl.stencilOp(gl.REPLACE, gl.REPLACE, gl.REPLACE); gl.depthFunc(gl.ALWAYS); gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, q.R.length / 4); gl.depthFunc(gl.LEQUAL); return q;
  };
  // Deux prises de la scène, l'avant-dernière et la dernière : meler dessine entre les deux. os3 : un os de l'une à l'autre ; s'il a tourné de plus d'un sixième de tour, il saute.
  let prise0 = null, prise1 = null; const os3 = (a, p, b, q, o, u) => { let s = 0, n = 0; for (const c of [0, 1, 2, 4, 5, 6, 8, 9, 10]) { s += a[p + c] * b[q + c]; n += b[q + c] * b[q + c]; } if (s < .7 * n) { const [A, i] = u < .5 ? [a, p] : [b, q]; for (let c = 0; c < 12; c++) rows[o + c] = A[i + c]; } else for (let c = 0; c < 12; c++) rows[o + c] = a[p + c] + (b[q + c] - a[p + c]) * u; };
  let W = 0, H = 0, dpr = 1, reprise = false, nrow = 0, used = [], scr = [], pools = [];
  return {
    lib, rows, lent /* pas de carte graphique */, toile: lent /* le décor gardé d'une image à l'autre ; partie.js l'allume aussi quand l'appareil peine */, pr: 2, riche: true /* les détails de près ; partie.js les coupe si l'appareil peine */, snow: 0, pluie: 0 /* 1 : il pleut, le sol est mouillé */, sec: 0 /* la canicule : l'herbe jaunie */, temps: 0 /* le vent, l'eau */,
    /** La ville (jeu/ville.js) : son terrain et ses objets ; null pour s'en passer. */
    get ville() { return ville?.V || null; }, set ville(V) { poser(V); }, hall: 0 /* les couloirs, de 0 (allumés) à 1 (noirs) */, canvas, get size() { return [W, H]; },
    /** Les salles posées : { m: son modèle, x, y, z, in: à l'intérieur (éclairée la nuit), dim: de 0 (allumée) à 1 (noire) }. */
    layout: kit ? [] : [{ m: "tout", x: 0, y: 0, z: 0 }],
    /** Un écran : son bord bas au centre (x, y, z), sa taille, son genre (1 scope, 2 poste, 3 scanner) et ce qu'il montre. */
    /** Un écran vivant ; w négatif : il regarde vers x, pas vers y. */
    screen(x, y, z, w, h, type, ...d) { scr.push([x, y, z, w, h, type, d]); },
    /** Une lumière au sol en (x, y, z), de demi-axes a et b, tournée de h ; phare : elle s'évase vers l'avant. */
    pool(x, y, z, a, b, h, rgb, phare = 0) { pools.push([x, y, z, a, b, Math.cos(h), Math.sin(h), rgb, phare]); if (this.pluie && z < 1.2 && !phare && !/^(herbe|jardin)$/.test(ville?.V.type?.(x + a * .75, y + a * .75))) pools.push([x + a * .75, y + a * .75, z, a * 1.2, 1.8 + a * .08, .70711, .70711, rgb.map((v) => v * .55), 0]); /* sur le mouillé, la lampe s'étire vers nous */ },
    /** Le halo d'une lampe, dans l'air, de rayon r. */
    halo(x, y, z, r, rgb) { pools.push([x, y, z, r, r, 1, 0, rgb, 0, 1]); },
    /** Les toits de l'hôpital, en rectangles : rien n'y tombe. À donner après la ville. */
    couvrir(R) { if (ville) couvrir(R, ville.V.bornes); },
    begin() { nrow = 0; scr = []; pools = []; for (const m of used) m.rows.length = 0; used = []; },
    /** Réserve une ligne ; rend son décalage dans rows. */
    row(alpha = 1, ink = 1, floor = 0) {
      if (nrow >= MAXROWS) return -1;
      const o = nrow++ * ROWW * 4, r = rows; r[o + 224] = alpha; r[o + 225] = ink; r[o + 226] = floor; r[o + 227] = 0;
      for (let i = 228; i < 236; i++) r[o + i] = 1;
      return o;
    },
    /** Dessine un modèle avec la ligne qui commence en o ; shadow : il porte une ombre. */
    draw(name, o, shadow = true) { const m = models[name]; if (!m) throw new Error("modèle inconnu : " + name); if (!m.rows.length) used.push(m); m.rows.push(shadow ? o / (ROWW * 4) : -1 - o / (ROWW * 4)); },
    /** Un appareil trop lent (partie.js) : la scène ne se calcule plus qu'une dizaine de fois par seconde ; garder en retient une prise, meler(u) en refait une image, de l'avant-dernière (0) à la dernière (1). */
    garder() { const q = photographier(prise0); prise0 = prise1; prise1 = q; q.mod = used.map((m) => [m, m.rows.slice()]); q.scr = scr; q.pools = pools; q.temps = this.temps; if (prise0) apparier(prise0, q); else q.de.fill(-1, 0, q.n); },
    oublier() { prise0 = prise1 = null; },
    meler(u) {
      const A = prise0, B = prise1, S = ROWW * 4, L = (a, b) => a + (b - a) * u; this.begin(); nrow = B.n; rows.set(B.rows.subarray(0, nrow * S)); for (const [m, l] of B.mod) { used.push(m); for (const r of l) m.rows.push(r); } scr = B.scr; pools = B.pools; if (!A) return;
      for (let i = 0; i < nrow; i++) { const j = B.de[i]; if (j < 0) continue; const o = i * S, p = j * S; for (let k = 0; k < B.nb[i]; k++) os3(A.rows, p + k * 12, B.rows, o + k * 12, o + k * 12, u); rows[o + 224] = L(A.rows[p + 224], B.rows[o + 224]); rows[o + 226] = L(A.rows[p + 226], B.rows[o + 226]); }
      this.temps = L(A.temps, B.temps); scr = scr.map((q, i) => { const a = A.scr[i]; return a && a[0] === q[0] && a[1] === q[1] ? [...q.slice(0, 6), [L(a[6][0] || 0, q[6][0] || 0), ...q[6].slice(1)]] : q; });
      if (A.pools.length === pools.length) pools = pools.map((q, i) => { const a = A.pools[i]; return Math.abs(a[0] - q[0]) + Math.abs(a[1] - q[1]) < 12 && a[3] === q[3] ? [L(a[0], q[0]), L(a[1], q[1]), ...q.slice(2)] : q; });
    },
    /* vide : une couleur de fond, sans ville autour. Pour les images détourées (art/), rendues deux fois, sur blanc puis sur noir. */
    render(view, cam, night) {
      if (gl.isContextLost()) return;
      const vig = Math.max(view[0], view[1]) <= 256 && canvas.width >= view[0] * this.pr && canvas.height >= view[1] * this.pr, d = lent && !vig ? Math.min(this.pr, LENT) : this.pr; repos--;      // vig : un portrait, dans le coin de l'image, sans la retailler
      if (vig) reprise = true; else if (reprise) { reprise = false; if (view[0] === W && view[1] === H) return; }      // après un portrait, l'image entière arrive tout de suite
      if (!vig && (view[0] !== W || view[1] !== H || d !== dpr)) { W = view[0]; H = view[1]; dpr = d; canvas.width = Math.round(W * dpr); canvas.height = Math.round(H * dpr); }
      const [vw, vh] = vig ? view : [W, H]; if (vig) gl.viewport(0, canvas.height - vh * d, vw * d, vh * d); else gl.viewport(0, 0, canvas.width, canvas.height);
      gl.stencilMask(255); gl.depthMask(true); if (this.pluie && this.layout.length) night = night.map((v, i) => v * [.90, .93, .97][i]); const sn = this.snow, nn = Math.max(0, Math.min(1, (night[0] - .66) / .34)), nu = nn * nn * (3 - 2 * nn), avec = ville && this.layout.length > 0 && !this.vide, fond = [.894, .925, .949].map((v, i) => v * night[i] * (.62 + .38 * nu)), cl = this.vide || (avec ? fond : [.725, .89, .627].map((v, i) => (v + ([.95, .975, 1][i] * ([.80, .86, .86][i] * (1 - nu) + nu) - v) * sn * .9) * night[i])); const toile = this.toile && avec && !vig && tissable(), vif = toile && lent; gl.clearColor(...cl, 1); gl.clearDepth(1); gl.clearStencil(0); if (!vif) { if (etat) etat.sale = true; gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT | gl.STENCIL_BUFFER_BIT); } else if (vive?.w !== canvas.width || vive.h !== canvas.height) { defaire(vive); defaire(autre); vive = tampon(canvas.width, canvas.height); autre = tampon(canvas.width, canvas.height); etat = null; }
      gl.enable(gl.DEPTH_TEST); gl.depthFunc(gl.LEQUAL); gl.disable(gl.BLEND); gl.disable(gl.CULL_FACE); gl.disable(gl.STENCIL_TEST);
      if (toile) cam = { k: cam.k, ox: Math.round(cam.ox * d) / d, oy: Math.round(cam.oy * d) / d };      // au point près : la toile glisse sans se flouter
      const C = cadrer(this, cam, vw, vh, d, night), { a0, a1, b0, b1, px, lod, lp, ink } = C, garnir = toile && deLaToile(this, cam, vw, vh, d, night, nu, fond, vif ? vive.fb : null), pp = toile ? pPt : pP, ps = toile ? pSt : pS;
      const neuves = toile && C.seen.some(([q]) => !devant.dedans.has(q)), pluie = avec && (this.pluie || sn), sale = etat?.sale; let ret = null; if (vif) { ret = retoucher(C, garnir, neuves || this.tout, fond); this.refait = ret ? ret.part : 0; if (neuves) etat.net = false; if (!ret && !sale && !pluie) return gl.bindFramebuffer(gl.FRAMEBUFFER, null); if (ret && !ret.n) ret = false; }
      const peint = !vif || ret; if (!toile) decor(C, avec, fond); else if (neuves) decor(C, false, fond, devant.dedans);      // une salle qui se pose à peine : à part
      if (vif) pochoir(); if (peint && scr.length) { use(pScr, C); gl.bindVertexArray(ev); for (const [x, y, z, w, h, t, d] of scr) { gl.uniform4f(pScr.u.uO, x, y, z, 0); gl.uniform4f(pScr.u.uS, Math.abs(w), h, t, w < 0 ? 1 : 0); gl.uniform4f(pScr.u.uD, d[0] || 0, d[1] || 0, d[2] || 0, d[3] || 0); gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4); } }
      if (peint && pools.length) { use(pp, C); if (toile) { garnir(pp); gl.uniform1f(pp.u.uA, noirVille(this, nu)); } gl.bindVertexArray(ev); gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE); gl.depthMask(false); for (const [x, y, z, a, b, c, s, k, f, air = 0] of pools) { gl.uniform4f(pp.u.uO, x, y, z, air); gl.uniform4f(pp.u.uS, a, b, c, s); gl.uniform4f(pp.u.uD, k[0], k[1], k[2], f); gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4); } gl.depthMask(true); gl.disable(gl.BLEND); }
      if (peint && nrow) {
      gl.activeTexture(gl.TEXTURE2); gl.bindTexture(gl.TEXTURE_2D, rt); gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, ROWW, nrow, gl.RGBA, gl.FLOAT, rows);
      // Les exemplaires de chaque modèle, d'abord ceux qui font de l'ombre.
      let n = 0;
      for (const m of used) for (const f of [0, 1]) {      // les opaques, puis ceux qui se fondent
        m.at[f] = n; const l = vif ? m.vus : m.rows, net = (r) => (rows[(r < 0 ? -1 - r : r) * ROWW * 4 + 224] < .995) == f;
        for (const r of l) if (r >= 0 && net(r)) inst[n++] = r; m.sh[f] = n - m.at[f]; for (const r of l) if (r < 0 && net(r)) inst[n++] = -1 - r; m.cnt[f] = n - m.at[f];
      }
      gl.bindBuffer(gl.ARRAY_BUFFER, rb); gl.bufferSubData(gl.ARRAY_BUFFER, 0, inst, 0, n);
      const all = (count, f, j, k) => { for (const m of used) { const c = m[count][f]; if (!c) continue; if (j > 2 && m.M) alleger(m); if (!m.l[j][k + 1]) continue; gl.bindVertexArray(m.vao); if (m.ou !== m.at[f]) gl.vertexAttribPointer(5, 1, gl.FLOAT, false, 4, (m.ou = m.at[f]) * 4); gl.drawElementsInstanced(gl.TRIANGLES, m.l[j][k + 1], gl.UNSIGNED_SHORT, m.l[j][k] * 2, c); } };
      ombrer(); if (avec && !toile) ombresVille(C, nu);
      use(ps, C); gl.uniform1i(ps.u.uR, 2); gl.uniform1f(ps.u.uA, .24); if (toile) garnir(ps); for (const f of [0, 1]) all("sh", f, px < OMBRE ? 4 : px < 14 ? Math.min(2, lod + 1) : 0, 0);
      if (vif) pochoir(); else gl.disable(gl.STENCIL_TEST); gl.disable(gl.BLEND); gl.depthMask(true);
      gl.enable(gl.CULL_FACE); gl.frontFace(gl.CW);
      for (const f of [0, 1]) {
        if (f && !used.some((m) => m.cnt[1])) break;
        const P = f ? pF : pM; use(P, C); gl.uniform1i(P.u.uR, 2); gl.uniform1f(P.u.uSnow, sn); gl.uniform1i(P.u.uInk, 0); gl.cullFace(gl.BACK); if (f) gl.enable(gl.SAMPLE_ALPHA_TO_COVERAGE); all("cnt", f, lp, 0);
        // Le trait d'encre : la coque un peu gonflée, vue de dos.
        gl.uniform1i(P.u.uInk, 1); gl.uniform1f(P.u.uPx, ink); gl.cullFace(gl.FRONT); all("cnt", f, lp, 2);
      }
      gl.disable(gl.SAMPLE_ALPHA_TO_COVERAGE);
      // Les vitres, par-dessus.
      gl.cullFace(gl.BACK); gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA); gl.depthMask(false); use(pSet, C); gl.activeTexture(gl.TEXTURE0); gl.uniform1i(pSet.u.uL, 0); gl.uniform1f(pSet.u.uPied, 2 * ink / cam.k + .25); gl.uniform1i(pSet.u.uInk, 0); salles(C, true, 0); gl.depthMask(true); gl.disable(gl.BLEND);
      } else if (vif ? false : !nrow) return;
      if (vif) { gl.disable(gl.STENCIL_TEST); if (pluie) { copier(vive, autre, 0, 0, gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT); gl.bindFramebuffer(gl.FRAMEBUFFER, autre.fb); } }
      // La pluie ou la neige : par-dessus tout, le même nombre de gouttes à l'écran à tous les zooms.
      if (pluie) {
        const x = (a0 + a1) / 2 / 1.7320508, y = (b0 + b1) / 2, L = 1.25 ** Math.ceil(Math.log((a1 - a0) * .5774 + (b1 - b0) + 90) / Math.log(1.25)), n = (this.riche ? 1 : .55) * (sn ? 1700 : 1500) * Math.min(1, .35 + vw * vh / 1.3e6);
        gl.disable(gl.CULL_FACE); gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA); gl.depthMask(false); use(pT, C); gl.activeTexture(gl.TEXTURE3); gl.bindTexture(gl.TEXTURE_2D, abri); gl.uniform1i(pT.u.uM, 3); gl.uniform4f(pT.u.uBase, ...ville.V.bornes); gl.uniform4f(pT.u.uC, x + y, y - x, L, 0); gl.uniform1f(pT.u.uT, this.temps % 3600); gl.uniform1f(pT.u.uNeige, sn ? 1 : 0); const q = .55 + .45 * nu; sn ? gl.uniform4f(pT.u.uD, .97 * q + .03, .98 * q + .02, 1, .92) : gl.uniform4f(pT.u.uD, .80, .88, 1, .42 + .12 * nu);
        gl.bindVertexArray(ev); gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, Math.round(n)); gl.depthMask(true); gl.disable(gl.BLEND);
      }
      if (vif) { copier(pluie ? autre : vive, null, 0, 0, gl.COLOR_BUFFER_BIT); gl.bindFramebuffer(gl.FRAMEBUFFER, null); }
      gl.bindVertexArray(null);
    },
  };
}
