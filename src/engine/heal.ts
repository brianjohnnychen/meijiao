/** Canvas 2D spot-healing: soft clone-stamp from nearby clean skin. */

export interface HealStamp {
  x: number // normalised 0..1 in oriented/cropped view
  y: number
  r: number // radius as fraction of min(w,h), typically 0.01..0.08
}

/** Soft radial brush weight. */
function brushWeight(dx: number, dy: number, r: number) {
  const d = Math.hypot(dx, dy) / r
  if (d >= 1) return 0
  const t = 1 - d
  return t * t * (3 - 2 * t) // smoothstep-ish
}

/**
 * Apply one heal stamp onto `dst` (RGBA ImageData of size w×h).
 * Samples from an offset toward image centre / slightly up-left of the spot,
 * which usually lands on clearer skin for facial blemishes.
 */
export function applyHealStamp(dst: ImageData, stamp: HealStamp, w: number, h: number) {
  const cx = stamp.x * w, cy = stamp.y * h
  const rPx = Math.max(3, stamp.r * Math.min(w, h))
  // Prefer sampling from a nearby region (offset ~1.6 radii toward face centre-ish).
  const towardX = 0.5 * w - cx, towardY = 0.42 * h - cy
  const len = Math.hypot(towardX, towardY) || 1
  const ox = (towardX / len) * rPx * 1.6
  const oy = (towardY / len) * rPx * 1.6
  const srcX = Math.round(cx + ox)
  const srcY = Math.round(cy + oy)
  const data = dst.data
  const r0 = Math.ceil(rPx)
  for (let dy = -r0; dy <= r0; dy++) {
    for (let dx = -r0; dx <= r0; dx++) {
      const wgt = brushWeight(dx, dy, rPx)
      if (wgt <= 0) continue
      const x = Math.round(cx + dx), y = Math.round(cy + dy)
      if (x < 0 || y < 0 || x >= w || y >= h) continue
      const sx = Math.min(w - 1, Math.max(0, srcX + dx))
      const sy = Math.min(h - 1, Math.max(0, srcY + dy))
      const di = (y * w + x) * 4
      const si = (sy * w + sx) * 4
      // Blend colour + lightly flatten local contrast for a healed look
      for (let c = 0; c < 3; c++) {
        const src = data[si + c]
        const cur = data[di + c]
        data[di + c] = Math.round(cur + (src - cur) * wgt * 0.92)
      }
    }
  }
}

/** Apply all stamps onto a copy of the base canvas; returns a new canvas. */
export function healCanvas(base: CanvasImageSource, stamps: HealStamp[], w: number, h: number): HTMLCanvasElement {
  const c = document.createElement('canvas'); c.width = w; c.height = h
  const ctx = c.getContext('2d', { willReadFrequently: true })!
  ctx.drawImage(base, 0, 0, w, h)
  if (!stamps.length) return c
  const img = ctx.getImageData(0, 0, w, h)
  for (const s of stamps) applyHealStamp(img, s, w, h)
  ctx.putImageData(img, 0, 0)
  return c
}

/**
 * Auto-detect small dark spots inside a rough centre skin window.
 * Returns up to `limit` candidate heal stamps (no face mesh required).
 */
export function autoDetectBlemishes(
  src: CanvasImageSource, w: number, h: number, limit = 12,
): HealStamp[] {
  const c = document.createElement('canvas'); c.width = w; c.height = h
  const ctx = c.getContext('2d', { willReadFrequently: true })!
  ctx.drawImage(src, 0, 0, w, h)
  const { data } = ctx.getImageData(0, 0, w, h)
  const x0 = Math.floor(w * 0.28), x1 = Math.floor(w * 0.72)
  const y0 = Math.floor(h * 0.22), y1 = Math.floor(h * 0.72)
  const candidates: { x: number; y: number; score: number }[] = []
  const step = Math.max(2, Math.round(Math.min(w, h) / 180))
  for (let y = y0; y < y1; y += step) {
    for (let x = x0; x < x1; x += step) {
      const i = (y * w + x) * 4
      const r = data[i], g = data[i + 1], b = data[i + 2]
      const L = 0.299 * r + 0.587 * g + 0.114 * b
      // Skin-ish chroma window
      const cb = 128 + (-37.797 * r - 74.203 * g + 112 * b) / 255 * 128
      const cr = 128 + (112 * r - 93.786 * g - 18.214 * b) / 255 * 128
      if (cb < 77 || cb > 127 || cr < 133 || cr > 173) continue
      // Local neighbourhood mean
      let sum = 0, n = 0
      const rad = step * 3
      for (let yy = y - rad; yy <= y + rad; yy += step) {
        for (let xx = x - rad; xx <= x + rad; xx += step) {
          if (xx < 0 || yy < 0 || xx >= w || yy >= h) continue
          const j = (yy * w + xx) * 4
          sum += 0.299 * data[j] + 0.587 * data[j + 1] + 0.114 * data[j + 2]
          n++
        }
      }
      const mean = sum / (n || 1)
      const score = mean - L
      if (score > 18 && L < 170) candidates.push({ x: x / w, y: y / h, score })
    }
  }
  candidates.sort((a, b) => b.score - a.score)
  // Non-max suppression
  const out: HealStamp[] = []
  const minDist = 0.035
  for (const cnd of candidates) {
    if (out.some(o => Math.hypot(o.x - cnd.x, o.y - cnd.y) < minDist)) continue
    out.push({ x: cnd.x, y: cnd.y, r: 0.018 })
    if (out.length >= limit) break
  }
  return out
}
