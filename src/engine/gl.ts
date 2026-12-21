import type { EditState } from './types'
import { MAX_WARP_OPS, type WarpOp, hexToRgb } from './facegeom'
import { findFilter } from './filters'

const VS = `#version 300 es
in vec2 aPos; out vec2 vUv;
void main(){ vUv = aPos*0.5+0.5; gl_Position = vec4(aPos,0.,1.); }`

const BLUR_FS = `#version 300 es
precision highp float; in vec2 vUv; out vec4 o;
uniform sampler2D uTex; uniform vec2 uDir;
void main(){
  float w[5] = float[](0.227027,0.1945946,0.1216216,0.054054,0.016216);
  vec3 c = texture(uTex, vUv).rgb*w[0];
  for(int i=1;i<5;i++){ c += texture(uTex, vUv+uDir*float(i)).rgb*w[i]; c += texture(uTex, vUv-uDir*float(i)).rgb*w[i]; }
  o = vec4(c,1.);
}`

const COLOR_FS = `#version 300 es
precision highp float; in vec2 vUv; out vec4 o;
uniform sampler2D uSrc, uBlurS, uBlurL, uMaskA, uMaskB, uMaskC;
uniform float uHasMask, uAspect, uSeed;
// adjust
uniform float uBright, uContrast, uSat, uWarm, uTint, uHi, uSh, uSharp, uVig, uGrain, uFade;
// filter
uniform float uFilt, uMono, uTintAmt; uniform vec3 uShTint, uHiTint;
// beauty
uniform float uSmooth, uBrighten, uEven, uEyeB, uTeeth, uDark;
// makeup
uniform float uLip, uBlush, uShadow, uLiner, uBrows, uContour; uniform vec3 uLipC, uBlushC, uShadowC;
// blur fx: mode 0 none 1 radial 2 linear 3 portrait
uniform float uBlurMode, uBlurAmt, uBlurSize, uBlurAngle; uniform vec2 uBlurC;

float lum(vec3 c){ return dot(c, vec3(0.299,0.587,0.114)); }
float hash(vec2 p){ return fract(sin(dot(p, vec2(12.9898,78.233))+uSeed)*43758.5453); }
vec3 sat(vec3 c, float s){ float l=lum(c); return mix(vec3(l), c, s); }
float skinLike(vec3 c){ // YCbCr skin window, soft
  float cb = 128. + (-37.797*c.r - 74.203*c.g + 112.*c.b);
  float cr = 128. + (112.*c.r - 93.786*c.g - 18.214*c.b);
  return smoothstep(70.,85.,cb)*(1.-smoothstep(120.,135.,cb)) * smoothstep(130.,140.,cr)*(1.-smoothstep(165.,178.,cr));
}
void main(){
  vec3 src = texture(uSrc, vUv).rgb;
  vec3 bS = texture(uBlurS, vUv).rgb;
  vec3 bL = texture(uBlurL, vUv).rgb;
  vec3 c = src;
  vec3 mA = vec3(0.), mB = vec3(0.), mC = vec3(0.);
  if(uHasMask > 0.5){ mA = texture(uMaskA, vUv).rgb; mB = texture(uMaskB, vUv).rgb; mC = texture(uMaskC, vUv).rgb; }
  float skin = clamp(mA.r - mB.g*1.5 - mA.g*1.2, 0., 1.);
  float lips = clamp(mA.g - mB.r*1.6, 0., 1.);
  float chroma = max(max(src.r,src.g),src.b) - min(min(src.r,src.g),src.b);
  float teeth = mB.r * smoothstep(0.30, 0.55, lum(src)) * (1. - smoothstep(0.12, 0.30, chroma));

  // ---- beauty ----
  if(uHasMask > 0.5){
    float sk = skin * mix(0.35, 1., skinLike(src));
    // smooth: blend towards small blur but keep fine detail (high-pass retained 35%)
    vec3 hp = src - bS;
    c = mix(c, bS + hp*0.35, uSmooth*sk);
    // even tone: pull chroma towards large blur chroma
    vec3 evenC = bL + (lum(c) - lum(bL));
    c = mix(c, evenC, uEven*sk*0.8);
    // brighten skin
    c = mix(c, sat(c*1.12 + 0.03, 0.92), uBrighten*sk*0.7);
    // dark circles
    vec3 dc = bL*1.06 + 0.02;
    c = mix(c, dc, uDark*mB.b*0.75);
    // eyes
    c = mix(c, (c-0.5)*1.25+0.5+0.06, uEyeB*mB.g);
    // teeth
    c = mix(c, sat(c*1.08+0.05, 0.45), uTeeth*teeth);
    // ---- makeup ----
    float l = lum(c);
    vec3 lip = uLipC * (l*1.4+0.08);          // multiply-style: keeps lip texture
    c = mix(c, lip, uLip*lips*0.8);
    c = mix(c, c*(1.-uBlush*0.15) + uBlushC*uBlush*0.35*mC.r, mC.r*0.9);
    c = mix(c, uShadowC*(l*1.1+0.1), uShadow*mA.b*0.8);
    c = mix(c, c*0.45, uLiner*mC.b);     // liner+brows darken
    c = mix(c, c*0.6,  uBrows*mC.b*0.6);
    c = mix(c, c*0.78, uContour*mC.g);
  }

  // ---- sharpen ----
  c += (c - bS) * uSharp * 1.5;

  // ---- blur fx ----
  if(uBlurMode > 0.5){
    vec2 d = (vUv - uBlurC) * vec2(uAspect, 1.);
    float m = 0.;
    if(uBlurMode < 1.5){ m = smoothstep(uBlurSize, uBlurSize*1.9+0.05, length(d)); }
    else if(uBlurMode < 2.5){ vec2 n = vec2(cos(uBlurAngle), sin(uBlurAngle)); m = smoothstep(uBlurSize*0.5, uBlurSize*1.2+0.05, abs(dot(d,n))); }
    else { m = 1. - clamp(mA.r*1.3, 0., 1.); }
    c = mix(c, bL, m*uBlurAmt);
  }

  // ---- adjust ----
  c *= 1. + uBright*0.6;
  c = (c-0.5)*(1.+uContrast*0.8)+0.5;
  c += vec3(uWarm*0.12, uWarm*0.03 - uTint*0.06, -uWarm*0.12 + uTint*0.05);
  c = sat(c, 1.+uSat);
  float L = lum(c);
  c += uHi * smoothstep(0.5,1.,L) * 0.35;
  c += uSh * (1.-smoothstep(0.,0.5,L)) * 0.35;
  // filter tint + mono
  if(uFilt > 0.){
    vec3 fc = mix(c, vec3(L), uMono);
    float L2 = lum(fc);
    vec3 toned = mix(fc*uShTint*2.0, fc*uHiTint, smoothstep(0.15,0.85,L2));
    fc = mix(fc, toned, uTintAmt);
    c = mix(c, fc, uFilt);
  }
  c = mix(c, c*0.82+0.09, uFade);
  // vignette
  vec2 vd = (vUv-0.5)*vec2(uAspect,1.);
  c *= 1. - uVig * smoothstep(0.35, 1.1, length(vd)) * 0.9;
  // grain
  c += (hash(vUv*vec2(1920.,1080.)) - 0.5) * uGrain * 0.18;
  o = vec4(clamp(c,0.,1.),1.);
}`

const WARP_FS = `#version 300 es
precision highp float; in vec2 vUv; out vec4 o;
uniform sampler2D uTex; uniform float uAspect;
uniform int uCount; uniform vec2 uOpC[64]; uniform float uOpR[64]; uniform vec2 uOpD[64]; uniform vec2 uOpS[64];
// crop/orient: uRot (0..3), uFlip, uStraight (rad), uZoom, uCrop (x,y,w,h)
uniform float uRot, uFlip, uStraight, uZoom; uniform vec4 uCrop;
void main(){
  vec2 vuv = vec2(vUv.x, 1.-vUv.y);       // screen is y-up, textures are top-down
  vec2 uv = uCrop.xy + vuv*uCrop.zw;       // oriented space
  // undo rot90 steps
  if(uRot > 0.5 && uRot < 1.5) uv = vec2(1.-uv.y, uv.x);
  else if(uRot > 1.5 && uRot < 2.5) uv = vec2(1.-uv.x, 1.-uv.y);
  else if(uRot > 2.5) uv = vec2(uv.y, 1.-uv.x);
  if(uFlip > 0.5) uv.x = 1.-uv.x;
  // undo straighten
  vec2 d = (uv-0.5)*vec2(uAspect,1.) / uZoom;
  float cs = cos(-uStraight), sn = sin(-uStraight);
  d = vec2(d.x*cs - d.y*sn, d.x*sn + d.y*cs);
  uv = d/vec2(uAspect,1.) + 0.5;
  // liquify (inverse mapping)
  vec2 p = uv;
  for(int i=0;i<64;i++){ if(i>=uCount) break;
    vec2 q = (p - uOpC[i]) * vec2(uAspect,1.);
    float dd = length(q)/uOpR[i];
    if(dd < 1.){
      float f = 1. - dd*dd; f = f*f;           // smooth falloff
      vec2 off = -uOpD[i]*f;                    // translate
      vec2 s = 1. - (uOpS[i]-1.)*f;             // inverse scale
      vec2 qs = q*s / vec2(uAspect,1.) + uOpC[i];
      uv = qs + off;
      p = uv;
    }
  }
  o = texture(uTex, clamp(uv, 0.001, 0.999));
}`

function compile(gl: WebGL2RenderingContext, vs: string, fs: string) {
  const mk = (t: number, s: string) => { const sh = gl.createShader(t)!; gl.shaderSource(sh, s); gl.compileShader(sh); if (!gl.getShaderParameter(sh, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(sh) ?? 'shader'); return sh }
  const p = gl.createProgram()!; gl.attachShader(p, mk(gl.VERTEX_SHADER, vs)); gl.attachShader(p, mk(gl.FRAGMENT_SHADER, fs)); gl.linkProgram(p)
  if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(p) ?? 'link')
  return p
}

export class Renderer {
  gl: WebGL2RenderingContext
  private pBlur: WebGLProgram; private pColor: WebGLProgram; private pWarp: WebGLProgram
  private src: WebGLTexture | null = null
  private masks: (WebGLTexture | null)[] = [null, null, null]
  private fbos: { fb: WebGLFramebuffer; tex: WebGLTexture }[] = []
  private fboW = 0; private fboH = 0
  srcW = 0; srcH = 0
  hasMask = false

  canvas: HTMLCanvasElement
  constructor(canvas: HTMLCanvasElement) {
    this.canvas = canvas
    const gl = canvas.getContext('webgl2', { premultipliedAlpha: false, preserveDrawingBuffer: true })
    if (!gl) throw new Error('WebGL2 unavailable')
    this.gl = gl
    this.pBlur = compile(gl, VS, BLUR_FS); this.pColor = compile(gl, VS, COLOR_FS); this.pWarp = compile(gl, VS, WARP_FS)
    const buf = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, buf)
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW)
    for (const p of [this.pBlur, this.pColor, this.pWarp]) { const loc = gl.getAttribLocation(p, 'aPos'); gl.enableVertexAttribArray(loc); gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0) }
  }

  private tex(img?: TexImageSource, w?: number, h?: number) {
    const gl = this.gl; const t = gl.createTexture()!; gl.bindTexture(gl.TEXTURE_2D, t)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE)
    if (img) gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, img)
    else gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, w!, h!, 0, gl.RGBA, gl.UNSIGNED_BYTE, null)
    return t
  }

  setSource(img: ImageBitmap | HTMLCanvasElement | HTMLVideoElement) {
    const gl = this.gl
    if (this.src) gl.deleteTexture(this.src)
    const vw = (img as HTMLVideoElement).videoWidth, vh = (img as HTMLVideoElement).videoHeight
    this.src = this.tex(img); this.srcW = vw || img.width; this.srcH = vh || img.height
  }

  setMasks(m: { A: HTMLCanvasElement; B: HTMLCanvasElement; C: HTMLCanvasElement } | null) {
    const gl = this.gl
    this.masks.forEach(t => t && gl.deleteTexture(t)); this.masks = [null, null, null]
    this.hasMask = !!m
    if (!m) return
    this.masks = [this.tex(m.A), this.tex(m.B), this.tex(m.C)]
  }

  private ensureFbos(w: number, h: number) {
    if (this.fboW === w && this.fboH === h && this.fbos.length) return
    const gl = this.gl
    this.fbos.forEach(f => { gl.deleteFramebuffer(f.fb); gl.deleteTexture(f.tex) })
    this.fbos = []
    for (let i = 0; i < 5; i++) {
      const tex = this.tex(undefined, w, h); const fb = gl.createFramebuffer()!
      gl.bindFramebuffer(gl.FRAMEBUFFER, fb); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, tex, 0)
      this.fbos.push({ fb, tex })
    }
    this.fboW = w; this.fboH = h
  }

  private bind(unit: number, t: WebGLTexture | null) { const gl = this.gl; gl.activeTexture(gl.TEXTURE0 + unit); gl.bindTexture(gl.TEXTURE_2D, t) }
  private u(p: WebGLProgram, n: string) { return this.gl.getUniformLocation(p, n) }

  /** Output size for a given state (oriented + cropped). */
  outputSize(s: EditState, maxSide: number) {
    const rot = ((s.crop.rotate % 4) + 4) % 4
    const ow = rot % 2 ? this.srcH : this.srcW, oh = rot % 2 ? this.srcW : this.srcH
    let w = ow * s.crop.w, h = oh * s.crop.h
    const k = Math.min(1, maxSide / Math.max(w, h)); w = Math.round(w * k); h = Math.round(h * k)
    return { w: Math.max(2, w), h: Math.max(2, h) }
  }

  render(s: EditState, ops: WarpOp[], outW: number, outH: number) {
    const gl = this.gl; if (!this.src) return
    const cap = Math.max(1600, Math.min(2400, Math.max(outW, outH))) // preview 1600, export up to 2400
    const work = Math.min(1, cap / Math.max(this.srcW, this.srcH))
    const W = Math.round(this.srcW * work), H = Math.round(this.srcH * work)
    this.ensureFbos(W, H)
    const [fbS1, fbS2, fbL1, fbL2, fbC] = this.fbos
    gl.viewport(0, 0, W, H)
    // blur small
    const blur = (inTex: WebGLTexture, a: typeof fbS1, b: typeof fbS1, px: number) => {
      gl.useProgram(this.pBlur); gl.uniform1i(this.u(this.pBlur, 'uTex'), 0)
      gl.bindFramebuffer(gl.FRAMEBUFFER, a.fb); this.bind(0, inTex); gl.uniform2f(this.u(this.pBlur, 'uDir'), px / W, 0); gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4)
      gl.bindFramebuffer(gl.FRAMEBUFFER, b.fb); this.bind(0, a.tex); gl.uniform2f(this.u(this.pBlur, 'uDir'), 0, px / H); gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4)
    }
    const base = Math.max(W, H)
    blur(this.src, fbS1, fbS2, base * 0.0025)
    blur(fbS2.tex, fbL1, fbL2, base * 0.006)
    blur(fbL2.tex, fbL1, fbL2, base * 0.012)
    // colour pass
    const p = this.pColor; gl.useProgram(p)
    gl.bindFramebuffer(gl.FRAMEBUFFER, fbC.fb)
    this.bind(0, this.src); this.bind(1, fbS2.tex); this.bind(2, fbL2.tex); this.bind(3, this.masks[0]); this.bind(4, this.masks[1]); this.bind(5, this.masks[2])
    ;['uSrc', 'uBlurS', 'uBlurL', 'uMaskA', 'uMaskB', 'uMaskC'].forEach((n, i) => gl.uniform1i(this.u(p, n), i))
    const f1 = (n: string, v: number) => gl.uniform1f(this.u(p, n), v)
    const k = (v: number) => v / 100
    f1('uHasMask', this.hasMask ? 1 : 0); f1('uAspect', W / H); f1('uSeed', 7.13)
    const a = s.adjust, filt = findFilter(s.filter.id), fi = filt ? k(s.filter.intensity) : 0
    const fa = filt?.adj ?? {}
    const mixA = (key: keyof typeof a) => k(a[key] + (fa[key] ?? 0) * fi)
    f1('uBright', mixA('brightness')); f1('uContrast', mixA('contrast')); f1('uSat', mixA('saturation')); f1('uWarm', mixA('warmth')); f1('uTint', mixA('tint'))
    f1('uHi', mixA('highlights')); f1('uSh', mixA('shadows')); f1('uSharp', mixA('sharpen')); f1('uVig', mixA('vignette')); f1('uGrain', mixA('grain')); f1('uFade', mixA('fade'))
    f1('uFilt', fi); f1('uMono', filt?.mono ?? 0); f1('uTintAmt', filt?.tintAmt ?? 0)
    gl.uniform3fv(this.u(p, 'uShTint'), filt?.shadowTint ?? [0.5, 0.5, 0.5]); gl.uniform3fv(this.u(p, 'uHiTint'), filt?.highlightTint ?? [1, 1, 1])
    const b = s.beauty
    f1('uSmooth', k(b.smooth)); f1('uBrighten', k(b.brighten)); f1('uEven', k(b.evenTone)); f1('uEyeB', k(b.eyeBright)); f1('uTeeth', k(b.teeth)); f1('uDark', k(b.darkCircle))
    const m = s.makeup
    f1('uLip', k(m.lipstick)); f1('uBlush', k(m.blush)); f1('uShadow', k(m.eyeshadow)); f1('uLiner', k(m.eyeliner)); f1('uBrows', k(m.brows)); f1('uContour', k(m.contour))
    gl.uniform3fv(this.u(p, 'uLipC'), hexToRgb(m.lipstickColor)); gl.uniform3fv(this.u(p, 'uBlushC'), hexToRgb(m.blushColor)); gl.uniform3fv(this.u(p, 'uShadowC'), hexToRgb(m.eyeshadowColor))
    const bf = s.blur
    f1('uBlurMode', { none: 0, radial: 1, linear: 2, portrait: 3 }[bf.mode]); f1('uBlurAmt', k(bf.amount)); f1('uBlurSize', bf.size); f1('uBlurAngle', bf.angle)
    gl.uniform2f(this.u(p, 'uBlurC'), bf.cx, bf.cy)
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4)
    // warp + crop to screen
    const q = this.pWarp; gl.useProgram(q)
    gl.bindFramebuffer(gl.FRAMEBUFFER, null)
    if (this.canvas.width !== outW || this.canvas.height !== outH) { this.canvas.width = outW; this.canvas.height = outH }
    gl.viewport(0, 0, outW, outH)
    this.bind(0, fbC.tex); gl.uniform1i(this.u(q, 'uTex'), 0)
    gl.uniform1f(this.u(q, 'uAspect'), W / H)
    const n = Math.min(MAX_WARP_OPS, ops.length); gl.uniform1i(this.u(q, 'uCount'), n)
    if (n) {
      const C = new Float32Array(MAX_WARP_OPS * 2), R = new Float32Array(MAX_WARP_OPS), D = new Float32Array(MAX_WARP_OPS * 2), S = new Float32Array(MAX_WARP_OPS * 2)
      ops.slice(0, n).forEach((o, i) => { C[i * 2] = o.cx; C[i * 2 + 1] = o.cy; R[i] = o.r; D[i * 2] = o.dx; D[i * 2 + 1] = o.dy; S[i * 2] = o.sx; S[i * 2 + 1] = o.sy })
      gl.uniform2fv(this.u(q, 'uOpC'), C); gl.uniform1fv(this.u(q, 'uOpR'), R); gl.uniform2fv(this.u(q, 'uOpD'), D); gl.uniform2fv(this.u(q, 'uOpS'), S)
    }
    const c = s.crop; const rot = ((c.rotate % 4) + 4) % 4
    const ang = c.straighten * Math.PI / 180
    const zoom = Math.abs(Math.cos(ang)) + Math.abs(Math.sin(ang)) * Math.max(W / H, H / W)
    gl.uniform1f(this.u(q, 'uRot'), rot); gl.uniform1f(this.u(q, 'uFlip'), c.flipH ? 1 : 0); gl.uniform1f(this.u(q, 'uStraight'), ang); gl.uniform1f(this.u(q, 'uZoom'), zoom)
    gl.uniform4f(this.u(q, 'uCrop'), c.x, c.y, c.w, c.h)
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4)
  }

  dispose() { const gl = this.gl; this.fbos.forEach(f => { gl.deleteFramebuffer(f.fb); gl.deleteTexture(f.tex) }); if (this.src) gl.deleteTexture(this.src); this.masks.forEach(t => t && gl.deleteTexture(t)) }
}
