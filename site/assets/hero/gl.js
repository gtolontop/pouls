// Le rendu : l'image du décor et sa profondeur (Blender), puis tout ce qui bouge, en vrais maillages (Blender aussi),
// dans le même tampon de profondeur. Un personnage passe derrière un mur sans qu'on ait rien à trier.
//
// Une vue isométrique vraie : ux = (x - y)·cos30, uy = (x + y)/2 - z. La profondeur d'un point est x + y + z.
// Chaque chose dessinée a une ligne dans une texture de nombres : ses os (3 × 4), sa palette, ses réglages.
const KMIN = -1100, KMAX = 1900;
const COMMON = `#version 300 es
precision highp float; precision highp int;
const float C30 = 0.8660254;
uniform vec4 uCam; uniform vec2 uView;
vec4 clip(vec3 g, float bias){ vec2 p = vec2((g.x - g.y) * C30, (g.x + g.y) * .5 - g.z) * uCam.x + uCam.yz;
  return vec4(p.x / uView.x * 2. - 1., 1. - p.y / uView.y * 2., clamp((${KMAX}. - (g.x + g.y + g.z + bias)) / ${KMAX - KMIN}., 0., 1.) * 2. - 1., 1.); }`;

const VS_BG = COMMON + `
in vec2 aU; in vec2 aT; out vec2 vT;
void main(){ vec2 p = aU * uCam.x + uCam.yz; gl_Position = vec4(p.x / uView.x * 2. - 1., 1. - p.y / uView.y * 2., 0., 1.); vT = aT; }`;
const FS_BG = `#version 300 es
precision highp float;
uniform sampler2D uC, uZ; uniform float uK0, uKq; uniform vec3 uNight; in vec2 vT; out vec4 o;
void main(){ vec4 z = texture(uZ, vT); float e = floor(z.r * 255. + .5) * 256. + floor(z.g * 255. + .5);
  if (e < .5) discard;
  gl_FragDepth = clamp((${KMAX}. - (e / uKq + uK0)) / ${KMAX - KMIN}., 0., 1.); o = vec4(texture(uC, vT).rgb * uNight, 1.); }`;

const SKIN = `
layout(location=0) in vec3 aP; layout(location=1) in vec3 aN; layout(location=2) in float aF; layout(location=3) in vec3 aB; layout(location=4) in vec4 aC; layout(location=5) in float aI;
uniform highp sampler2D uR;
vec4 T(int c){ return texelFetch(uR, ivec2(c, int(aI)), 0); }
mat4x3 bone(int b){ vec4 r0 = T(b * 3), r1 = T(b * 3 + 1), r2 = T(b * 3 + 2); return mat4x3(r0.x, r1.x, r2.x, r0.y, r1.y, r2.y, r0.z, r1.z, r2.z, r0.w, r1.w, r2.w); }
mat4x3 skin(){ int a = int(aB.x + .5); mat4x3 m = bone(a); float w = aB.z / 255.; if (w > .004) m = m * (1. - w) + bone(int(aB.y + .5)) * w; return m; }`;
const VS_M = COMMON + SKIN + `
uniform float uPx; uniform bool uInk;
out vec3 vN; out vec3 vC; flat out float vF; flat out float vA; flat out float vG;
void main(){
  mat4x3 m = skin(); vec3 g = m * vec4(aP * .01, 1.); vN = normalize(mat3(m) * aN); int s = int(aC.a * 255. + .5);
  vC = s == 255 ? aC.rgb : T(48 + s).rgb; vec4 p = T(56); vF = aF; vA = p.x; vG = 1.;
  int b = int(aB.x + .5); if (int(aF + .5) == 1) vG = b < 4 ? T(57)[b] : b < 8 ? T(58)[b - 4] : 1.;
  if (uInk) {
    if (int(aF + .5) == 3 || int(aF + .5) == 1) { gl_Position = vec4(2., 2., 2., 1.); return; }
    vec4 c = clip(g, -.5); vec2 n = vec2((vN.x - vN.y) * C30, vN.z - (vN.x + vN.y) * .5); float l = length(n);
    gl_Position = c + vec4((l > .001 ? n / l : n) * uPx * p.y / uView * 2., 0., 0.);
  } else gl_Position = clip(g, .35);
}`;
const FS_M = `#version 300 es
precision highp float;
in vec3 vN; in vec3 vC; flat in float vF; flat in float vA; flat in float vG; uniform bool uInk; uniform vec3 uNight; out vec4 o;
const vec3 L = vec3(-.314, .591, .743), H = vec3(.1586, .7019, .6944);
void main(){
  if (vA < .995) { ivec2 q = ivec2(gl_FragCoord.xy) & 3; int k = q.x ^ q.y; float b = float(((k & 1) << 3) | ((q.y & 1) << 2) | (k & 2) | ((q.y & 2) >> 1)); if (vA * 16. <= b + .5) discard; }
  int f = int(vF + .5);
  if (uInk) { o = vec4(mix(vC * .3, vec3(.09, .14, .25), .62) * mix(vec3(1.), uNight, .5), 1.); return; }
  if (f == 1) { o = vec4(mix(vC * .45, min(vC * 1.12 + .04, 1.), vG), 1.); return; }
  vec3 n = normalize(vN); float t = smoothstep(-.12, .55, dot(n, L));
  vec3 c = vC * mix(vec3(.70, .73, .86), vec3(1.03, 1.01, .985), t) + vC * .07 * max(n.z, 0.);
  if (f == 2) c += .34 * smoothstep(.93, .975, dot(n, normalize(H + vec3(.2, 0., .1))));
  o = vec4(min(c, 1.) * uNight, 1.);
}`;
// L'ombre portée : le même maillage, couché sur le sol le long de la lumière.
const VS_S = COMMON + SKIN + `
void main(){ vec3 g = skin() * vec4(aP * .01, 1.); vec4 p = T(56); float h = max(0., g.z - p.z); gl_Position = clip(vec3(g.x + .4226 * h, g.y - .7954 * h, p.z), 1.1); }`;
const FS_S = `#version 300 es
precision mediump float; uniform float uA; out vec4 o; void main(){ o = vec4(.10, .12, .30, 1.) * uA; }`;

const bitmap = async (url, raw) => { const r = await fetch(url); if (!r.ok) throw new Error(url); return createImageBitmap(await r.blob(), raw ? { colorSpaceConversion: "none", premultiplyAlpha: "none" } : {}); };
const inflate = async (url) => { const r = await fetch(url); if (!r.ok) throw new Error(url); return new Response(r.body.pipeThrough(new DecompressionStream("gzip"))).arrayBuffer(); };

export const ROWW = 60, MAXROWS = 512;

export async function createGL(canvas, base, ver = "") {
  const gl = canvas.getContext("webgl2", { antialias: true, alpha: false, depth: true, stencil: true, powerPreference: "high-performance" });
  if (!gl) return null;
  const sh = (type, src) => { const s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s); if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s)); return s; };
  const prog = (vs, fs, attrs = []) => {
    const p = gl.createProgram(); gl.attachShader(p, sh(gl.VERTEX_SHADER, vs)); gl.attachShader(p, sh(gl.FRAGMENT_SHADER, fs));
    attrs.forEach((n, i) => gl.bindAttribLocation(p, i, n)); gl.linkProgram(p);
    if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(p));
    const u = {}; for (let i = 0; i < gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS); i++) { const nm = gl.getActiveUniform(p, i).name; u[nm] = gl.getUniformLocation(p, nm); }
    return { p, u };
  };
  const pBG = prog(VS_BG, FS_BG, ["aU", "aT"]), pM = prog(VS_M, FS_M), pS = prog(VS_S, FS_S);
  const [meta, lib, buf, cImg, zImg] = await Promise.all([
    fetch(base + "scene.json" + ver).then((r) => r.json()), fetch(base + "models.json" + ver).then((r) => r.json()), inflate(base + "models.bin.gz" + ver),
    bitmap(base + "scene.webp" + ver), bitmap(base + "depth.png" + ver, true)]);

  // Le décor, coupé en tuiles que n'importe quelle carte graphique accepte.
  const tex = (img, chan, mip) => {
    const t = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, t); gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1); gl.pixelStorei(gl.UNPACK_COLORSPACE_CONVERSION_WEBGL, gl.NONE);
    gl.texImage2D(gl.TEXTURE_2D, 0, chan === 2 ? gl.RG8 : gl.RGBA8, chan === 2 ? gl.RG : gl.RGBA, gl.UNSIGNED_BYTE, img); img.close?.();
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, mip ? gl.LINEAR : gl.NEAREST); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, mip ? gl.LINEAR_MIPMAP_LINEAR : gl.NEAREST);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE); if (mip) gl.generateMipmap(gl.TEXTURE_2D);
    return t;
  };
  const MAX = Math.min(2048, gl.getParameter(gl.MAX_TEXTURE_SIZE)), tiles = [];
  for (let y = 0; y < meta.h; y += MAX) for (let x = 0; x < meta.w; x += MAX) {
    const w = Math.min(MAX, meta.w - x), h = Math.min(MAX, meta.h - y);
    const [c, z] = await Promise.all([createImageBitmap(cImg, x, y, w, h), createImageBitmap(zImg, x, y, w, h, { colorSpaceConversion: "none", premultiplyAlpha: "none" })]);
    tiles.push({ u0: meta.ux0 + x / meta.scale, v0: meta.uy0 + y / meta.scale, u1: meta.ux0 + (x + w) / meta.scale, v1: meta.uy0 + (y + h) / meta.scale, c: tex(c, 4, true), z: tex(z, 2, false) });
  }
  cImg.close(); zImg.close();
  const qv = gl.createVertexArray(), qb = gl.createBuffer(), quad = new Float32Array(16);
  gl.bindVertexArray(qv); gl.bindBuffer(gl.ARRAY_BUFFER, qb); gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 16, 0); gl.enableVertexAttribArray(1); gl.vertexAttribPointer(1, 2, gl.FLOAT, false, 16, 8);

  // Les modèles : un seul tampon, un VAO par modèle.
  const vb = gl.createBuffer(), ib = gl.createBuffer(), rb = gl.createBuffer(), nb = lib.verts * lib.stride;
  gl.bindVertexArray(null);
  gl.bindBuffer(gl.ARRAY_BUFFER, vb); gl.bufferData(gl.ARRAY_BUFFER, new Uint8Array(buf, 0, nb), gl.STATIC_DRAW);
  const inst = new Float32Array(16384);
  gl.bindBuffer(gl.ARRAY_BUFFER, rb); gl.bufferData(gl.ARRAY_BUFFER, inst.byteLength, gl.DYNAMIC_DRAW);
  const models = {};
  for (const [name, [v0, , i0, n]] of Object.entries(lib.models)) {
    const vao = gl.createVertexArray(), o = v0 * lib.stride; gl.bindVertexArray(vao);
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, ib); if (!Object.keys(models).length) gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, new Uint8Array(buf, nb, lib.indices * 2), gl.STATIC_DRAW);
    gl.bindBuffer(gl.ARRAY_BUFFER, vb);
    for (let i = 0; i < 6; i++) gl.enableVertexAttribArray(i);
    gl.vertexAttribPointer(0, 3, gl.SHORT, false, 20, o); gl.vertexAttribPointer(1, 3, gl.BYTE, true, 20, o + 8); gl.vertexAttribPointer(2, 1, gl.UNSIGNED_BYTE, false, 20, o + 11);
    gl.vertexAttribPointer(3, 3, gl.UNSIGNED_BYTE, false, 20, o + 12); gl.vertexAttribPointer(4, 4, gl.UNSIGNED_BYTE, true, 20, o + 16); gl.vertexAttribDivisor(5, 1);
    models[name] = { vao, i0, n, rows: [], sh: 0 };
  }
  gl.bindVertexArray(null);
  // La table des nombres : une ligne par chose.
  const rows = new Float32Array(ROWW * MAXROWS * 4), rt = gl.createTexture();
  gl.activeTexture(gl.TEXTURE2); gl.bindTexture(gl.TEXTURE_2D, rt); gl.texStorage2D(gl.TEXTURE_2D, 1, gl.RGBA32F, ROWW, MAXROWS);
  for (const p of [gl.TEXTURE_MIN_FILTER, gl.TEXTURE_MAG_FILTER]) gl.texParameteri(gl.TEXTURE_2D, p, gl.NEAREST);

  let W = 0, H = 0, dpr = 1, nrow = 0, used = [];
  return {
    lib, rows, pr: 2,
    begin() { nrow = 0; for (const m of used) m.rows.length = 0; used = []; },
    /** Réserve une ligne ; rend son décalage dans rows. */
    row(alpha = 1, ink = 1, floor = 0) {
      if (nrow >= MAXROWS) return -1;
      const o = nrow++ * ROWW * 4, r = rows; r[o + 224] = alpha; r[o + 225] = ink; r[o + 226] = floor; r[o + 227] = 0;
      for (let i = 228; i < 236; i++) r[o + i] = 1;
      return o;
    },
    /** Dessine un modèle avec la ligne qui commence en o ; shadow : il porte une ombre. */
    draw(name, o, shadow = true) { const m = models[name]; if (!m) throw new Error("modèle inconnu : " + name); if (!m.rows.length) used.push(m); m.rows.push(shadow ? o / (ROWW * 4) : -1 - o / (ROWW * 4)); },
    render(view, cam, night) {
      const d = Math.min(this.pr, window.devicePixelRatio || 1);
      if (view[0] !== W || view[1] !== H || d !== dpr) { W = view[0]; H = view[1]; dpr = d; canvas.width = Math.round(W * dpr); canvas.height = Math.round(H * dpr); }
      gl.viewport(0, 0, canvas.width, canvas.height);
      gl.stencilMask(255); gl.depthMask(true); gl.clearColor(.725 * night[0], .89 * night[1], .627 * night[2], 1); gl.clearDepth(1); gl.clearStencil(0); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT | gl.STENCIL_BUFFER_BIT);
      gl.enable(gl.DEPTH_TEST); gl.depthFunc(gl.LEQUAL); gl.disable(gl.BLEND); gl.disable(gl.CULL_FACE); gl.disable(gl.STENCIL_TEST);
      const use = (P) => { gl.useProgram(P.p); gl.uniform4f(P.u.uCam, cam.k, cam.ox, cam.oy, 0); gl.uniform2f(P.u.uView, W, H); if (P.u.uNight) gl.uniform3fv(P.u.uNight, night); };
      // Le décor, seulement ce qui est à l'écran.
      use(pBG); gl.uniform1f(pBG.u.uK0, meta.k0); gl.uniform1f(pBG.u.uKq, meta.kq); gl.uniform1i(pBG.u.uC, 0); gl.uniform1i(pBG.u.uZ, 1);
      gl.bindVertexArray(qv); gl.bindBuffer(gl.ARRAY_BUFFER, qb);
      const a0 = -cam.ox / cam.k, a1 = (W - cam.ox) / cam.k, b0 = -cam.oy / cam.k, b1 = (H - cam.oy) / cam.k;
      for (const t of tiles) {
        if (t.u1 < a0 || t.u0 > a1 || t.v1 < b0 || t.v0 > b1) continue;
        gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, t.c); gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, t.z);
        quad.set([t.u0, t.v0, 0, 0, t.u1, t.v0, 1, 0, t.u0, t.v1, 0, 1, t.u1, t.v1, 1, 1]); gl.bufferData(gl.ARRAY_BUFFER, quad, gl.STREAM_DRAW); gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
      }
      if (!nrow) return;
      gl.activeTexture(gl.TEXTURE2); gl.bindTexture(gl.TEXTURE_2D, rt); gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, ROWW, nrow, gl.RGBA, gl.FLOAT, rows);
      // Les exemplaires de chaque modèle, d'abord ceux qui font de l'ombre.
      let n = 0;
      for (const m of used) { m.at = n; for (const r of m.rows) if (r >= 0) inst[n++] = r; m.sh = n - m.at; for (const r of m.rows) if (r < 0) inst[n++] = -1 - r; m.cnt = n - m.at; }
      gl.bindBuffer(gl.ARRAY_BUFFER, rb); gl.bufferSubData(gl.ARRAY_BUFFER, 0, inst, 0, n);
      const all = (count) => { for (const m of used) { const c = m[count]; if (!c) continue; gl.bindVertexArray(m.vao); gl.vertexAttribPointer(5, 1, gl.FLOAT, false, 4, m.at * 4); gl.drawElementsInstanced(gl.TRIANGLES, m.n, gl.UNSIGNED_SHORT, m.i0 * 2, c); } };
      // Les ombres : une seule couche, même là où deux ombres se croisent.
      gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA); gl.enable(gl.STENCIL_TEST); gl.stencilFunc(gl.EQUAL, 0, 255); gl.stencilOp(gl.KEEP, gl.KEEP, gl.INCR); gl.depthMask(false);
      use(pS); gl.uniform1i(pS.u.uR, 2); gl.uniform1f(pS.u.uA, .24); all("sh");
      gl.disable(gl.STENCIL_TEST); gl.disable(gl.BLEND); gl.depthMask(true);
      gl.enable(gl.CULL_FACE); gl.frontFace(gl.CW);
      use(pM); gl.uniform1i(pM.u.uR, 2); gl.uniform1i(pM.u.uInk, 0); gl.cullFace(gl.BACK); all("cnt");
      // Le trait d'encre : la coque un peu gonflée, vue de dos.
      gl.uniform1i(pM.u.uInk, 1); gl.uniform1f(pM.u.uPx, Math.max(.7, Math.min(1.7, .3 * cam.k))); gl.cullFace(gl.FRONT); all("cnt");
      gl.bindVertexArray(null);
    },
  };
}
