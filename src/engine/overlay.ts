import type { EditState, Face, Crop } from './types'
import { drawHair } from './hair'
import { healCanvas } from './heal'

let healCache: { key: string; canvas: HTMLCanvasElement } | null = null

/** Map a face from source-normalised space into the cropped view used by the overlay. */
export function mapFacesToView(faces: Face[], crop: Crop): Face[] {
  return faces.map(f => f.map(p => {
    let x = p.x, y = p.y
    if (crop.flipH) x = 1 - x
    // Approximate 90° rotates for hair placement when user has rotated the crop
    const rot = ((crop.rotate % 4) + 4) % 4
    if (rot === 1) { const t = x; x = y; y = 1 - t }
    else if (rot === 2) { x = 1 - x; y = 1 - y }
    else if (rot === 3) { const t = x; x = 1 - y; y = t }
    return {
      x: crop.w > 1e-6 ? (x - crop.x) / crop.w : x,
      y: crop.h > 1e-6 ? (y - crop.y) / crop.h : y,
      z: p.z,
    }
  }))
}

/** Draw overlays in normalised coords onto ctx of size w×h. `base` is the rendered photo (for mosaic brush). */
export function drawOverlay(
  ctx: CanvasRenderingContext2D,
  s: EditState,
  w: number,
  h: number,
  base?: CanvasImageSource,
  clear = true,
  faces?: Face[] | null,
) {
  const u = Math.min(w, h) / 1000 // unit: values stored relative to a 1000px short side
  if (clear) ctx.clearRect(0, 0, w, h)

  // Spot heals — clone-stamp onto a temp buffer then draw (needs the GL photo as base)
  if (s.heals.length && base) {
    const key = `${w}x${h}:${s.heals.map(h => `${h.x.toFixed(3)},${h.y.toFixed(3)},${h.r.toFixed(3)}`).join(';')}`
    if (!healCache || healCache.key !== key) {
      healCache = { key, canvas: healCanvas(base, s.heals, w, h) }
    }
    ctx.drawImage(healCache.canvas, 0, 0)
  }

  // Hairstyle overlay (landmark-aligned silhouettes)
  if (faces?.length && s.hair.id !== 'none' && s.hair.intensity > 0) {
    const mapped = mapFacesToView(faces, s.crop)
    drawHair(ctx, mapped, s.hair.id, s.hair.color, s.hair.intensity, w, h)
  }

  // strokes
  for (const st of s.strokes) {
    if (st.points.length < 1) continue
    if (st.mosaic && base) {
      const cell = Math.max(6, st.width * u * 0.6)
      ctx.save(); ctx.beginPath()
      ctx.lineWidth = st.width * u * 1.6; ctx.lineCap = 'round'; ctx.lineJoin = 'round'
      st.points.forEach(([x, y], i) => i ? ctx.lineTo(x * w, y * h) : ctx.moveTo(x * w, y * h))
      if (st.points.length === 1) ctx.lineTo(st.points[0][0] * w + 0.1, st.points[0][1] * h)
      ctx.strokeStyle = '#000'; ctx.stroke()
      ctx.clip()
      // pixelate: draw base downscaled then upscaled
      const tmp = document.createElement('canvas'); tmp.width = Math.ceil(w / cell); tmp.height = Math.ceil(h / cell)
      const tc = tmp.getContext('2d')!; tc.imageSmoothingEnabled = false; tc.drawImage(base, 0, 0, tmp.width, tmp.height)
      ctx.imageSmoothingEnabled = false; ctx.drawImage(tmp, 0, 0, w, h); ctx.imageSmoothingEnabled = true
      ctx.restore()
      continue
    }
    ctx.save(); ctx.strokeStyle = st.color; ctx.lineWidth = st.width * u; ctx.lineCap = 'round'; ctx.lineJoin = 'round'; ctx.beginPath()
    st.points.forEach(([x, y], i) => i ? ctx.lineTo(x * w, y * h) : ctx.moveTo(x * w, y * h))
    if (st.points.length === 1) ctx.lineTo(st.points[0][0] * w + 0.1, st.points[0][1] * h)
    ctx.stroke(); ctx.restore()
  }
  // stickers
  for (const sk of s.stickers) {
    ctx.save(); ctx.translate(sk.x * w, sk.y * h); ctx.rotate(sk.rotate * Math.PI / 180)
    ctx.font = `${sk.size * u}px "Apple Color Emoji","Segoe UI Emoji","Noto Color Emoji",sans-serif`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'
    ctx.fillText(sk.emoji, 0, 0); ctx.restore()
  }
  // text
  for (const t of s.texts) {
    ctx.save(); ctx.translate(t.x * w, t.y * h); ctx.rotate(t.rotate * Math.PI / 180)
    ctx.font = `600 ${t.size * u}px ${t.font}`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'
    const lines = t.text.split('\n'); const lh = t.size * u * 1.2; const y0 = -(lines.length - 1) * lh / 2
    lines.forEach((ln, i) => {
      if (t.outline !== 'none') { ctx.lineWidth = t.size * u * 0.12; ctx.strokeStyle = t.outline; ctx.lineJoin = 'round'; ctx.strokeText(ln, 0, y0 + i * lh) }
      ctx.fillStyle = t.color; ctx.fillText(ln, 0, y0 + i * lh)
    })
    ctx.restore()
  }
  // frame
  const f = s.frame
  if (f.id !== 'none') {
    const b = f.size * u * 6
    ctx.save()
    if (f.id === 'white' || f.id === 'black' || f.id === 'polaroid') {
      ctx.strokeStyle = f.id === 'black' ? '#111' : '#fff'; ctx.lineWidth = b * 2; ctx.strokeRect(0, 0, w, h)
      if (f.id === 'polaroid') { ctx.fillStyle = '#fff'; ctx.fillRect(0, h - b * 4, w, b * 4) }
    } else if (f.id === 'film') {
      ctx.fillStyle = '#111'; ctx.fillRect(0, 0, w, b * 2); ctx.fillRect(0, h - b * 2, w, b * 2)
      ctx.fillStyle = '#eee'; const hole = b * 0.8
      for (let x = b; x < w; x += hole * 2.2) { ctx.fillRect(x, b * 0.6, hole, hole); ctx.fillRect(x, h - b * 0.6 - hole, hole, hole) }
    } else if (f.id === 'rounded') {
      ctx.globalCompositeOperation = 'destination-over'
      // rounded corners drawn as mask in compositor; here draw white corners over the photo
      ctx.globalCompositeOperation = 'source-over'; ctx.fillStyle = '#fff'
      const r = b * 4
      ctx.beginPath(); ctx.rect(0, 0, w, h); ctx.moveTo(r, 0); ctx.arcTo(w, 0, w, h, r); ctx.arcTo(w, h, 0, h, r); ctx.arcTo(0, h, 0, 0, r); ctx.arcTo(0, 0, w, 0, r); ctx.closePath()
      ctx.fill('evenodd')
    }
    ctx.restore()
  }
}

/** Composite GL output + overlay into a new canvas at the GL canvas size. */
export function composite(glCanvas: HTMLCanvasElement, s: EditState, faces?: Face[] | null): HTMLCanvasElement {
  const c = document.createElement('canvas'); c.width = glCanvas.width; c.height = glCanvas.height
  const x = c.getContext('2d')!
  x.drawImage(glCanvas, 0, 0)
  drawOverlay(x, s, c.width, c.height, glCanvas, false, faces)
  return c
}
