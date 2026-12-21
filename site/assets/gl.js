// Le rendu Blender du service, assemblé en direct : l'image du décor et sa profondeur, puis les personnages,
// chacun avec sa propre profondeur. La carte graphique fait le reste : un pixel de personnage ne s'affiche que
// s'il est plus près de l'œil que le décor (ou qu'un autre personnage) au même endroit.
//
// Toutes les positions sont en unités « u » du jeu : ux = (x - y)·cos30, uy = (x + y)/2 - z. La profondeur d'un
// point est x + y + z (plus grand = plus près).
const KMIN = -900, KMAX = 1700;
const depthOf = `float depthOf(float k){ return clamp((${KMAX.toFixed(1)} - k) / ${(KMAX - KMIN).toFixed(1)}, 0., 1.); }`;

const VS = `#version 300 es
in vec2 aU; in vec2 aT;
uniform vec4 uCam;   // u -> pixels CSS : px = u * uCam.x + uCam.yz ; uCam.w inutilisé
uniform vec2 uView;  // taille du cadre en pixels CSS
out vec2 vT; out vec2 vU;
void main(){ vec2 p = aU * uCam.x + uCam.yz; gl_Position = vec4(p.x / uView.x * 2. - 1., 1. - p.y / uView.y * 2., 0., 1.); vT = aT; vU = aU; }`;

const FS_BG = `#version 300 es
precision highp float;
uniform sampler2D uC; uniform sampler2D uZ; uniform float uK0; uniform float uKq;
in vec2 vT; out vec4 o;
${depthOf}
void main(){
  vec4 z = texture(uZ, vT);
  float e = floor(z.r * 255. + .5) * 256. + floor(z.g * 255. + .5);
  if (e < .5) discard;
  gl_FragDepth = depthOf(e / uKq + uK0);
  o = texture(uC, vT);
}`;

const FS_SH = `#version 300 es
precision highp float;
uniform float uZf; uniform float uA;
in vec2 vT; in vec2 vU; out vec4 o;
${depthOf}
void main(){
  float r = length(vT);
  if (r > 1.) discard;
  gl_FragDepth = depthOf(2. * (vU.y + uZf) + uZf + 1.);
  float a = uA * (1. - smoothstep(.35, 1., r));
  o = vec4(0., .03, .08, 1.) * a;
}`;

const FS_SP = `#version 300 es
precision highp float;
uniform sampler2D uC; uniform sampler2D uZ; uniform float uKey; uniform float uZq; uniform float uZ0; uniform float uA; uniform float uS; uniform vec3 uTint;
in vec2 vT; out vec4 o;
${depthOf}
void main(){
  vec4 c = texture(uC, vT);
  if (c.a < .3) discard;
  float zr = texture(uZ, vT).r * 255.;
  if (zr < .5) discard;
  gl_FragDepth = depthOf(uKey + (zr / uZq + uZ0) * uS + 1.5);
  o = vec4(mix(c.rgb, uTint * c.a, .0), c.a) * uA;
}`;

const load = async (url, raw) => {
  const r = await fetch(url);
  if (!r.ok) throw new Error(url);
  return createImageBitmap(await r.blob(), raw ? { colorSpaceConversion: "none", premultiplyAlpha: "none" } : { premultiplyAlpha: "premultiply" });
};

export async function createGL(canvas, base) {
  const gl = canvas.getContext("webgl2", { antialias: false, premultipliedAlpha: true, alpha: true, depth: true, powerPreference: "high-performance" });
  if (!gl) return null;
  const sh = (type, src) => { const s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s); if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s)); return s; };
  const prog = (fs) => {
    const p = gl.createProgram(); gl.attachShader(p, sh(gl.VERTEX_SHADER, VS)); gl.attachShader(p, sh(gl.FRAGMENT_SHADER, fs));
    gl.bindAttribLocation(p, 0, "aU"); gl.bindAttribLocation(p, 1, "aT"); gl.linkProgram(p);
    if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(p));
    const u = {}; const n = gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS);
    for (let i = 0; i < n; i++) { const nm = gl.getActiveUniform(p, i).name; u[nm] = gl.getUniformLocation(p, nm); }
    return { p, u };
  };
  const pBG = prog(FS_BG), pSH = prog(FS_SH), pSP = prog(FS_SP);
  const tex = (img, { mip = false, nearest = false } = {}) => {
    const t = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, t);
    gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, img);
    const f = nearest ? gl.NEAREST : gl.LINEAR;
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, f);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, mip ? gl.LINEAR_MIPMAP_LINEAR : f);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    if (mip) gl.generateMipmap(gl.TEXTURE_2D);
    return t;
  };
  // Le décor, coupé en tuiles que n'importe quelle carte graphique accepte.
  const [meta, idx] = await Promise.all([fetch(base + "scene.json").then((r) => r.json()), fetch(base + "sprites/index.json").then((r) => r.json())]);
  const [cImg, zImg] = await Promise.all([load(base + "scene.webp"), load(base + "depth.png", true)]);
  const MAX = Math.min(4096, gl.getParameter(gl.MAX_TEXTURE_SIZE));
  const nx = Math.ceil(meta.w / MAX), ny = Math.ceil(meta.h / MAX), tw = Math.ceil(meta.w / nx), th = Math.ceil(meta.h / ny);
  const tiles = [];
  for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) {
    const x = i * tw, y = j * th, w = Math.min(tw, meta.w - x), h = Math.min(th, meta.h - y);
    const [c, z] = await Promise.all([createImageBitmap(cImg, x, y, w, h, { premultiplyAlpha: "premultiply" }), createImageBitmap(zImg, x, y, w, h, { colorSpaceConversion: "none", premultiplyAlpha: "none" })]);
    tiles.push({ u0: meta.ux0 + x / meta.scale, v0: meta.uy0 + y / meta.scale, u1: meta.ux0 + (x + w) / meta.scale, v1: meta.uy0 + (y + h) / meta.scale, c: tex(c, { mip: true }), z: tex(z, { nearest: true }) });
  }
  // Les planches des personnages.
  const sheets = {};
  const SC = idx._.scale;
  await Promise.all(Object.entries(idx).filter(([k]) => k !== "_").flatMap(([name, parts]) => Object.entries(parts).map(async ([part, d]) => {
    const file = part === "std" ? name : name + "." + part;
    const [c, z] = await Promise.all([load(base + "sprites/" + file + ".webp"), load(base + "sprites/" + file + ".z.png", true)]).catch(() => []);
    if (!c) return;
    sheets[name + "." + part] = { ...d, W: c.width, H: c.height, c: tex(c, { mip: true }), z: tex(z, { nearest: true }), zq: d.zq || idx._.zq, z0: d.z0 ?? idx._.z0 };
  })));

  const vbo = gl.createBuffer(), vao = gl.createVertexArray();
  gl.bindVertexArray(vao); gl.bindBuffer(gl.ARRAY_BUFFER, vbo);
  gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 16, 0);
  gl.enableVertexAttribArray(1); gl.vertexAttribPointer(1, 2, gl.FLOAT, false, 16, 8);
  const quad = new Float32Array(16);
  const put = (u0, v0, u1, v1, s0, t0, s1, t1) => {
    quad.set([u0, v0, s0, t0, u1, v0, s1, t0, u0, v1, s0, t1, u1, v1, s1, t1]);
    gl.bufferData(gl.ARRAY_BUFFER, quad, gl.STREAM_DRAW); gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
  };
  const quad4 = (pts, st) => { // quatre coins quelconques (pour les ombres au sol)
    for (let i = 0; i < 4; i++) quad.set([pts[i][0], pts[i][1], st[i][0], st[i][1]], i * 4);
    gl.bufferData(gl.ARRAY_BUFFER, quad, gl.STREAM_DRAW); gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
  };
  const COS = Math.cos(Math.PI / 6);
  const U = (x, y, z) => [(x - y) * COS, (x + y) / 2 - z];

  let W = 0, H = 0, dpr = 1;
  const api = {
    sheets,
    /** view : la taille du cadre (pixels CSS) ; cam : px = u * k + [ox, oy]. */
    render(view, cam, list, shadows) {
      const d = Math.min(2, window.devicePixelRatio || 1);
      if (view[0] !== W || view[1] !== H || d !== dpr) { W = view[0]; H = view[1]; dpr = d; canvas.width = Math.round(W * dpr); canvas.height = Math.round(H * dpr); }
      gl.viewport(0, 0, canvas.width, canvas.height);
      gl.bindVertexArray(vao);
      gl.clearColor(0, 0, 0, 0); gl.clearDepth(1); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
      gl.enable(gl.DEPTH_TEST); gl.depthFunc(gl.LEQUAL);
      gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
      const setCam = (P) => { gl.useProgram(P.p); gl.uniform4f(P.u.uCam, cam.k, cam.ox, cam.oy, 0); gl.uniform2f(P.u.uView, W, H); };
      // Le décor, seulement ce qui est à l'écran.
      setCam(pBG); gl.depthMask(true);
      gl.uniform1f(pBG.u.uK0, meta.k0); gl.uniform1f(pBG.u.uKq, meta.kq); gl.uniform1i(pBG.u.uC, 0); gl.uniform1i(pBG.u.uZ, 1);
      const vu0 = -cam.ox / cam.k, vu1 = (W - cam.ox) / cam.k, vv0 = -cam.oy / cam.k, vv1 = (H - cam.oy) / cam.k;
      for (const t of tiles) {
        if (t.u1 < vu0 || t.u0 > vu1 || t.v1 < vv0 || t.v0 > vv1) continue;
        gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, t.c); gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, t.z);
        put(t.u0, t.v0, t.u1, t.v1, 0, 0, 1, 1);
      }
      // Les ombres, posées sur le sol, cachées par ce qui est devant.
      setCam(pSH); gl.depthMask(false);
      for (const s of shadows) {
        const pts = [U(s.x - s.rx, s.y - s.ry, s.z), U(s.x + s.rx, s.y - s.ry, s.z), U(s.x - s.rx, s.y + s.ry, s.z), U(s.x + s.rx, s.y + s.ry, s.z)];
        gl.uniform1f(pSH.u.uZf, s.z); gl.uniform1f(pSH.u.uA, s.a);
        quad4(pts, [[-1, -1], [1, -1], [-1, 1], [1, 1]]);
      }
      // Les personnages, du fond vers l'avant (pour les bords adoucis).
      setCam(pSP); gl.depthMask(true);
      gl.uniform1i(pSP.u.uC, 0); gl.uniform1i(pSP.u.uZ, 1); gl.uniform3f(pSP.u.uTint, 0, 0, 0);
      list.sort((a, b) => a.key - b.key);
      let last = null;
      for (const s of list) {
        const S = s.sheet;
        if (S !== last) {
          gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, S.c); gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, S.z);
          gl.uniform1f(pSP.u.uZq, S.zq); gl.uniform1f(pSP.u.uZ0, S.z0); last = S;
        }
        gl.uniform1f(pSP.u.uKey, s.key); gl.uniform1f(pSP.u.uA, s.a); gl.uniform1f(pSP.u.uS, s.s);
        const k = s.s / SC, [fx, fy] = s.f;
        const u0 = s.u - S.ax * k, v0 = s.v - S.ay * k;
        put(u0, v0, u0 + S.w * k, v0 + S.h * k, fx / S.W, fy / S.H, (fx + S.w) / S.W, (fy + S.h) / S.H);
      }
    },
    U,
  };
  return api;
}
