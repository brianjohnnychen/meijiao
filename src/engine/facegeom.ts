import { IDX } from './face'
import type { Face, Reshape, Makeup } from './types'

export interface WarpOp { cx: number; cy: number; r: number; dx: number; dy: number; sx: number; sy: number } // all normalised to image; sx/sy = scale (1 = none)

const dist = (a: { x: number; y: number }, b: { x: number; y: number }, asp: number) => Math.hypot((a.x - b.x) * asp, a.y - b.y)
const mid = (a: { x: number; y: number }, b: { x: number; y: number }) => ({ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 })

/** Build liquify ops for all faces. `asp` = width/height, so radii are in "height units". */
export function reshapeOps(faces: Face[], r: Reshape, asp: number): WarpOp[] {
  const ops: WarpOp[] = []
  for (const f of faces) {
    const L = (i: number) => f[i]
    const fw = dist(L(IDX.cheekL), L(IDX.cheekR), asp)     // face width (height units)
    const fh = dist(L(IDX.forehead), L(IDX.chin), asp)
    const center = mid(L(IDX.cheekL), L(IDX.cheekR))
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
    // Lower-face anchor: between nose tip and chin. Slimming pulls the jawline toward it, leaving ears/hair alone.
    const lowC = { x: (L(IDX.noseTip).x + L(IDX.chin).x) / 2, y: (L(IDX.noseTip).y * 0.4 + L(IDX.chin).y * 0.6) }
    // Face slim: cheek-jaw points (below ear level) toward lower-face anchor
    for (const i of [132, 361, 58, 288, 172, 397]) push(L(i), lowC, k(r.faceSlim) * 0.09, fw * 0.2)
    // Jaw: points near the chin, inward (V-line)
    for (const i of [136, 365, 150, 379]) push(L(i), lowC, k(r.jaw) * 0.1, fw * 0.17)
    // Chin: lengthen (+) / shorten (-)
    if (r.chin) ops.push({ cx: L(IDX.chin).x, cy: L(IDX.chin).y, r: fw * 0.3, dx: 0, dy: k(r.chin) * fh * 0.05, sx: 1, sy: 1 })
    // Forehead: raise hairline
    if (r.forehead) ops.push({ cx: L(IDX.forehead).x, cy: L(IDX.forehead).y, r: fw * 0.4, dx: 0, dy: -k(r.forehead) * fh * 0.05, sx: 1, sy: 1 })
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
  return ops.slice(0, 32)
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
    poly(a, f, IDX.lipsOuter, '#00ff00', fe * 0.6, 1.02)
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
    poly(b, f, IDX.lipsInner, '#ff0000', fe * 0.5, 0.95)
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
