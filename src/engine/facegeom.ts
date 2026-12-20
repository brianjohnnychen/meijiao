import { IDX } from './face'
import type { Face, Reshape, Makeup, Slim, LiquifyStroke } from './types'

export interface WarpOp { cx: number; cy: number; r: number; dx: number; dy: number; sx: number; sy: number } // all normalised to image; sx/sy = scale (1 = none)
export const MAX_WARP_OPS = 64

const dist = (a: { x: number; y: number }, b: { x: number; y: number }, asp: number) => Math.hypot((a.x - b.x) * asp, a.y - b.y)
const mid = (a: { x: number; y: number }, b: { x: number; y: number }) => ({ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 })

/** Build liquify ops for all faces. `asp` = width/height, so radii are in "height units". */
export function reshapeOps(faces: Face[], r: Reshape, asp: number): WarpOp[] {
  const ops: WarpOp[] = []
  for (const f of faces) {
    const L = (i: number) => f[i]
    const fw = dist(L(IDX.cheekL), L(IDX.cheekR), asp)     // face width (height units)
    const fh = dist(L(IDX.forehead), L(IDX.chin), asp)
    const eyeL = L(IDX.leftEyeC), eyeR = L(IDX.rightEyeC)
    const eyeW = dist(L(33), L(133), asp)
    const k = (v: number) => v / 100
    const push = (p: { x: number; y: number }, toward: { x: number; y: number }, amt: number, rad: number) => {
      if (!amt) return
      const dx = (toward.x - p.x) * amt, dy = (toward.y - p.y) * amt
      ops.push({ cx: p.x, cy: p.y, r: rad, dx, dy, sx: 1, sy: 1 })
    }
    const scale = (p: { x: number; y: number }, rad: number, sx: number, sy: number) => {
      if (sx === 1 && sy === 1) return
      ops.push({ cx: p.x, cy: p.y, r: rad, dx: 0, dy: 0, sx, sy })
    }
    // ---- V-line slimming: push each jaw-contour point toward the face midline at its own height.
    // Strength tapers from cheek (light) to chin (strong) so the face narrows into a point instead of being squeezed.
    const top = L(IDX.forehead), chin = L(IDX.chin)
    const midX = (y: number) => { const tt = (y - top.y) / ((chin.y - top.y) || 1); return top.x + (chin.x - top.x) * tt }
    const JAW_L = [93, 132, 58, 172, 136, 150, 149, 176, 148], JAW_R = [323, 361, 288, 397, 365, 379, 378, 400, 377]
    const contour = (idx: number[], amt: number, rad: number, taper: (t: number) => number) => {
      if (!amt) return
      idx.forEach((i, n) => {
        const p = L(i); const t = n / (idx.length - 1); const w = taper(t)
        const dx = (midX(p.y) - p.x) * amt * w
        if (Math.abs(dx) > 1e-5) ops.push({ cx: p.x, cy: p.y, r: rad, dx, dy: 0, sx: 1, sy: 1 })
      })
    }
    // faceSlim: cheek→chin taper, plus a slight downward pull on the chin tip for a pointed look
    contour(JAW_L, k(r.faceSlim) * 0.24, fw * 0.2, t => 0.2 + 0.8 * Math.pow(t, 1.6))
    contour(JAW_R, k(r.faceSlim) * 0.24, fw * 0.2, t => 0.2 + 0.8 * Math.pow(t, 1.6))
    if (r.faceSlim) ops.push({ cx: chin.x, cy: chin.y, r: fw * 0.26, dx: 0, dy: k(r.faceSlim) * fh * 0.045, sx: 1, sy: 1 })
    // jaw: only the lower half of the contour, flat strength (rounds off a square jaw)
    contour(JAW_L.slice(3), k(r.jaw) * 0.14, fw * 0.12, () => 1)
    contour(JAW_R.slice(3), k(r.jaw) * 0.14, fw * 0.12, () => 1)
    // Chin: lengthen (+) / shorten (-)
    if (r.chin) ops.push({ cx: chin.x, cy: chin.y, r: fw * 0.3, dx: 0, dy: k(r.chin) * fh * 0.05, sx: 1, sy: 1 })
    // Forehead: raise hairline
    if (r.forehead) ops.push({ cx: top.x, cy: top.y, r: fw * 0.4, dx: 0, dy: -k(r.forehead) * fh * 0.05, sx: 1, sy: 1 })
    // Nose slim: wings toward bridge line
    const noseC = L(IDX.noseTip)
    push(L(IDX.noseL), noseC, k(r.noseSlim) * 0.2, fw * 0.12)
    push(L(IDX.noseR), noseC, k(r.noseSlim) * 0.2, fw * 0.12)
    // Nose length
    if (r.noseLen) ops.push({ cx: noseC.x, cy: noseC.y, r: fw * 0.2, dx: 0, dy: k(r.noseLen) * fh * 0.04, sx: 1, sy: 1 })
    // Eye size
    scale(eyeL, eyeW * 1.2, 1 + k(r.eyeSize) * 0.14, 1 + k(r.eyeSize) * 0.18)
    scale(eyeR, eyeW * 1.2, 1 + k(r.eyeSize) * 0.14, 1 + k(r.eyeSize) * 0.18)
    // Eye distance: push eyes apart (+) / together (-)
    const eyeMid = mid(eyeL, eyeR)
    push(eyeL, eyeMid, -k(r.eyeDist) * 0.07, eyeW * 1.2)
    push(eyeR, eyeMid, -k(r.eyeDist) * 0.07, eyeW * 1.2)
    // Mouth size
    const mouthC = mid(L(IDX.lipTop), L(IDX.lipBot))
    const mouthW = dist(L(IDX.mouthL), L(IDX.mouthR), asp)
    scale(mouthC, mouthW * 0.9, 1 + k(r.mouth) * 0.18, 1 + k(r.mouth) * 0.12)
    // Lips fullness: vertical bloat
    scale(mouthC, mouthW * 0.75, 1 + k(r.lips) * 0.04, 1 + k(r.lips) * 0.28)
  }
  return ops.slice(0, MAX_WARP_OPS)
}

/** Auto face + body slimming from MediaPipe landmarks (and a torso heuristic below the chin). */
export function slimOps(faces: Face[], slim: Slim, asp: number): WarpOp[] {
  if (!slim.face && !slim.body) return []
  const ops: WarpOp[] = []
  // Face slim reuses reshape contour with the slim.face amount
  if (slim.face) {
    ops.push(...reshapeOps(faces, {
      faceSlim: slim.face, jaw: slim.face * 0.35, chin: 0, forehead: 0,
      noseSlim: 0, noseLen: 0, eyeSize: 0, eyeDist: 0, mouth: 0, lips: 0,
    }, asp))
  }
  if (slim.body && faces.length) {
    const f = faces[0]
    const chin = f[IDX.chin], cheekL = f[IDX.cheekL], cheekR = f[IDX.cheekR]
    const fw = Math.hypot((cheekL.x - cheekR.x) * asp, cheekL.y - cheekR.y) || 0.2
    const midX = (chin.x + (cheekL.x + cheekR.x) / 2) / 2
    const amt = (slim.body / 100) * 0.055
    // Horizontal inward pushes at neck / shoulder / waist estimates below the face
    const levels = [0.06, 0.16, 0.28, 0.42, 0.55]
    const widths = [0.55, 0.85, 1.05, 0.95, 0.75]
    for (let i = 0; i < levels.length; i++) {
      const y = chin.y + levels[i]
      if (y > 0.98) continue
      const half = fw * widths[i]
      const rad = fw * 0.28
      const pull = amt * (0.7 + i * 0.12)
      ops.push({ cx: midX - half, cy: y, r: rad, dx: pull * half / asp, dy: 0, sx: 1, sy: 1 })
      ops.push({ cx: midX + half, cy: y, r: rad, dx: -pull * half / asp, dy: 0, sx: 1, sy: 1 })
    }
  }
  return ops
}

/** Convert interactive liquify brush strokes into WarpOps. */
export function liquifyOps(strokes: LiquifyStroke[], asp: number): WarpOp[] {
  const ops: WarpOp[] = []
  for (const st of strokes) {
    if (st.points.length < 1) continue
    const r = Math.max(0.02, st.size)
    const k = (st.strength / 100) * 0.045
    if (st.mode === 'pinch') {
      for (const [x, y] of st.points) {
        // Radial squeeze toward brush centre (body/jaw slimming)
        ops.push({ cx: x, cy: y, r, dx: 0, dy: 0, sx: 1 - k * 2.2, sy: 1 - k * 0.6 })
      }
    } else {
      // Push along stroke direction
      for (let i = 1; i < st.points.length; i++) {
        const [x0, y0] = st.points[i - 1], [x1, y1] = st.points[i]
        const dx = x1 - x0, dy = y1 - y0
        const len = Math.hypot(dx * asp, dy) || 1e-6
        if (len < 0.002) continue
        ops.push({
          cx: x1, cy: y1, r,
          dx: (dx / len) * k * r * asp,
          dy: (dy / len) * k * r,
          sx: 1, sy: 1,
        })
      }
      if (st.points.length === 1) {
        const [x, y] = st.points[0]
        ops.push({ cx: x, cy: y, r, dx: 0, dy: 0, sx: 1 - k, sy: 1 - k * 0.4 })
      }
    }
  }
  return ops
}

/** Merge reshape + slim + liquify into a single WarpOp list capped at MAX_WARP_OPS. */
export function combineWarpOps(
  faces: Face[] | null,
  reshape: Reshape,
  slim: Slim,
  liquify: LiquifyStroke[],
  asp: number,
): WarpOp[] {
  const auto = faces?.length
    ? [...reshapeOps(faces, reshape, asp), ...slimOps(faces, slim, asp)]
    : slim.body || slim.face ? slimOps(faces ?? [], slim, asp) : reshapeOps([], reshape, asp)
  const brush = liquifyOps(liquify, asp)
  // Prefer keeping some brush ops even when auto reshape is dense
  const brushBudget = Math.min(brush.length, Math.max(16, MAX_WARP_OPS - Math.min(auto.length, 40)))
  const autoBudget = MAX_WARP_OPS - brushBudget
  return [...auto.slice(0, autoBudget), ...brush.slice(0, brushBudget)].slice(0, MAX_WARP_OPS)
}

/** Draw feathered region masks for beauty/makeup into three RGB canvases.
 *  A: R=skin G=lips B=eyeshadow   B: R=teeth G=eyes B=under-eye   C: R=blush G=contour B=eyeliner+brows */
export function buildMasks(faces: Face[], w: number, h: number, mk: Makeup) {
  const mk3 = () => { const c = document.createElement('canvas'); c.width = w; c.height = h; const x = c.getContext('2d')!; x.fillStyle = '#000'; x.fillRect(0, 0, w, h); x.globalCompositeOperation = 'lighter'; return [c, x] as const }
  const [A, a] = mk3(), [B, b] = mk3(), [C, c] = mk3()
  const fe = Math.max(2, Math.min(w, h) * 0.012)
  const poly = (x: CanvasRenderingContext2D, f: Face, idx: number[], color: string, blur = fe, expand = 1) => {
    const pts = idx.map(i => f[i])
    const cx = pts.reduce((s, p) => s + p.x, 0) / pts.length, cy = pts.reduce((s, p) => s + p.y, 0) / pts.length
    x.save(); x.filter = `blur(${blur}px)`; x.fillStyle = color; x.beginPath()
    pts.forEach((p, i) => { const px = (cx + (p.x - cx) * expand) * w, py = (cy + (p.y - cy) * expand) * h; i ? x.lineTo(px, py) : x.moveTo(px, py) })
    x.closePath(); x.fill(); x.restore()
  }
  const blob = (x: CanvasRenderingContext2D, px: number, py: number, rx: number, ry: number, color: string, blur: number, rot = 0) => {
    x.save(); x.filter = `blur(${blur}px)`; x.fillStyle = color; x.beginPath(); x.ellipse(px * w, py * h, rx, ry, rot, 0, Math.PI * 2); x.fill(); x.restore()
  }
  const stroke = (x: CanvasRenderingContext2D, f: Face, idx: number[], color: string, width: number, blur: number) => {
    x.save(); x.filter = `blur(${blur}px)`; x.strokeStyle = color; x.lineWidth = width; x.lineCap = 'round'; x.lineJoin = 'round'; x.beginPath()
    idx.forEach((i, k) => { const p = f[i]; k ? x.lineTo(p.x * w, p.y * h) : x.moveTo(p.x * w, p.y * h) }); x.stroke(); x.restore()
  }
  for (const f of faces) {
    const fw = Math.hypot((f[IDX.cheekL].x - f[IDX.cheekR].x) * w, (f[IDX.cheekL].y - f[IDX.cheekR].y) * h)
    // A: skin (oval expanded, minus eyes+lips via destination-out is not available in 'lighter'; we subtract in shader using B.G and A.G)
    poly(a, f, IDX.faceOval, '#ff0000', fe * 3, 1.08)
    poly(a, f, IDX.lipsOuter, '#00ff00', fe * 0.3, 1.0)
    // eyeshadow: band between upper lid and brow
    for (const [eye, brow] of [[IDX.leftEyeUpper, IDX.leftBrow], [IDX.rightEyeUpper, IDX.rightBrow]] as const) {
      const lid = eye.map(i => f[i]); const eyeC = lid.reduce((s, p) => s + p.y, 0) / lid.length
      const browC = brow.reduce((s, i) => s + f[i].y, 0) / brow.length
      const lift = (browC - eyeC) * 0.55
      a.save(); a.filter = `blur(${fe * 1.5}px)`; a.fillStyle = '#0000ff'; a.beginPath()
      lid.forEach((p, i) => i ? a.lineTo(p.x * w, p.y * h) : a.moveTo(p.x * w, p.y * h))
      for (let i = lid.length - 1; i >= 0; i--) a.lineTo(lid[i].x * w, (lid[i].y + lift) * h)
      a.closePath(); a.fill(); a.restore()
    }
    // B: teeth (inner mouth), eyes, under-eye
    poly(b, f, IDX.lipsInner, '#ff0000', fe * 0.3, 1.0)
    poly(b, f, IDX.leftEye, '#00ff00', fe * 0.5, 1.05); poly(b, f, IDX.rightEye, '#00ff00', fe * 0.5, 1.05)
    poly(b, f, IDX.leftUnderEye, '#0000ff', fe * 2, 1.0); poly(b, f, IDX.rightUnderEye, '#0000ff', fe * 2, 1.0)
    // C: blush (cheek apples), contour (face sides), liner + brows
    blob(c, f[IDX.leftCheek].x, f[IDX.leftCheek].y, fw * 0.17, fw * 0.12, '#ff0000', fw * 0.12)
    blob(c, f[IDX.rightCheek].x, f[IDX.rightCheek].y, fw * 0.17, fw * 0.12, '#ff0000', fw * 0.12)
    if (mk.contour) {
      stroke(c, f, [234, 93, 132, 58, 172, 136], '#00ff00', fw * 0.14, fw * 0.09)
      stroke(c, f, [454, 323, 361, 288, 397, 365], '#00ff00', fw * 0.14, fw * 0.09)
      stroke(c, f, [48, 49], '#00ff00', fw * 0.05, fw * 0.03); stroke(c, f, [278, 279], '#00ff00', fw * 0.05, fw * 0.03)
    }
    stroke(c, f, IDX.leftEyeUpper, '#0000ff', Math.max(1.5, fw * 0.018), fw * 0.006)
    stroke(c, f, IDX.rightEyeUpper, '#0000ff', Math.max(1.5, fw * 0.018), fw * 0.006)
    stroke(c, f, IDX.leftBrow.slice(0, 5), '#0000ff', fw * 0.04, fw * 0.02); stroke(c, f, IDX.rightBrow.slice(0, 5), '#0000ff', fw * 0.04, fw * 0.02)
  }
  return { A, B, C }
}

export function hexToRgb(hex: string): [number, number, number] {
  const n = parseInt(hex.replace('#', ''), 16)
  return [((n >> 16) & 255) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255]
}
