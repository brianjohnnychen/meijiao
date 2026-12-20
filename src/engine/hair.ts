import { IDX } from './face'
import type { Face } from './types'

export type HairCat = 'popular' | 'texture' | 'bangs' | 'curly' | 'straight' | 'short'

export interface HairStyle {
  id: string
  cat: HairCat
  name: [string, string] // zh, en
  /** Soft hair fill colour default */
  color: string
}

/** Curated presets inspired by BeautyCam 髮型 cards. */
export const HAIR_STYLES: HairStyle[] = [
  { id: 'halfup', cat: 'popular', name: ['半紮髮', 'Half-up'], color: '#2a1f18' },
  { id: 'longstraight', cat: 'popular', name: ['長直髮', 'Long straight'], color: '#1c1410' },
  { id: 'cloudbob', cat: 'popular', name: ['雲朵短髮', 'Cloud bob'], color: '#3a2a22' },
  { id: 'sidepart', cat: 'popular', name: ['日系旁分', 'JP side part'], color: '#241810' },
  { id: 'frenchcurl', cat: 'popular', name: ['法式捲髮', 'French curls'], color: '#2e2218' },
  { id: 'volume', cat: 'texture', name: ['蓬鬆感', 'Volume'], color: '#2a2018' },
  { id: 'silky', cat: 'texture', name: ['柔順', 'Silky'], color: '#1a120e' },
  { id: 'wispy', cat: 'bangs', name: ['空氣瀏海', 'Wispy bangs'], color: '#2c2018' },
  { id: 'curtain', cat: 'bangs', name: ['簾幕瀏海', 'Curtain bangs'], color: '#241810' },
  { id: 'fullbangs', cat: 'bangs', name: ['齊瀏海', 'Full bangs'], color: '#1e1612' },
  { id: 'softcurl', cat: 'curly', name: ['微捲', 'Soft curls'], color: '#2a1e16' },
  { id: 'wave', cat: 'curly', name: ['大波浪', 'Waves'], color: '#261c14' },
  { id: 'straightmid', cat: 'straight', name: ['中長直', 'Mid straight'], color: '#1c1410' },
  { id: 'sleek', cat: 'straight', name: ['俐落直髮', 'Sleek'], color: '#120e0c' },
  { id: 'pixie', cat: 'short', name: ['精靈短髮', 'Pixie'], color: '#2a221c' },
  { id: 'lob', cat: 'short', name: ['鎖骨髮', 'Lob'], color: '#241810' },
]

export const HAIR_CATS: { id: HairCat; zh: string; en: string }[] = [
  { id: 'popular', zh: '超人氣', en: 'Popular' },
  { id: 'texture', zh: '髮質', en: 'Texture' },
  { id: 'bangs', zh: '瀏海', en: 'Bangs' },
  { id: 'curly', zh: '捲髮', en: 'Curly' },
  { id: 'straight', zh: '直髮', en: 'Straight' },
  { id: 'short', zh: '短髮', en: 'Short' },
]

export const HAIR_COLORS = ['#1c1410', '#2a1f18', '#4a3428', '#6b4423', '#8b5a2b', '#c4a484', '#d4b896', '#e8d5b7', '#3d1c02', '#8b0000', '#4a3728', '#2f4f4f']

type Pt = { x: number; y: number }

function L(f: Face, i: number): Pt { return f[i] }
function oval(f: Face): Pt[] { return IDX.faceOval.map(i => L(f, i)) }
function midY(pts: Pt[]) { return pts.reduce((s, p) => s + p.y, 0) / pts.length }
function midX(pts: Pt[]) { return pts.reduce((s, p) => s + p.x, 0) / pts.length }

/** Build a closed path of control points for a given style, in normalised image space. */
function stylePath(f: Face, id: string): Pt[] {
  const o = oval(f)
  const chin = L(f, IDX.chin), top = L(f, IDX.forehead)
  const cheekL = L(f, IDX.cheekL), cheekR = L(f, IDX.cheekR)
  const fw = Math.abs(cheekR.x - cheekL.x) || 0.2
  const fh = Math.abs(chin.y - top.y) || 0.3
  const cx = midX(o)
  const hairline = { x: top.x, y: top.y - fh * 0.08 }

  const extend = (p: Pt, outX: number, downY: number): Pt => ({
    x: p.x + outX * fw, y: p.y + downY * fh,
  })

  switch (id) {
    case 'halfup': {
      // Crown bun volume + long sides
      const crown: Pt[] = [
        { x: cx - fw * 0.35, y: hairline.y - fh * 0.35 },
        { x: cx, y: hairline.y - fh * 0.48 },
        { x: cx + fw * 0.35, y: hairline.y - fh * 0.35 },
      ]
      const sides = [
        extend(cheekL, -0.55, 0.15), extend(cheekL, -0.5, 0.9),
        { x: chin.x - fw * 0.15, y: chin.y + fh * 0.55 },
        { x: chin.x + fw * 0.15, y: chin.y + fh * 0.55 },
        extend(cheekR, 0.5, 0.9), extend(cheekR, 0.55, 0.15),
      ]
      return [...crown, ...sides]
    }
    case 'longstraight':
    case 'sleek':
    case 'straightmid': {
      const len = id === 'straightmid' ? 0.55 : 0.95
      return [
        { x: cx - fw * 0.55, y: hairline.y - fh * 0.22 },
        { x: cx, y: hairline.y - fh * 0.32 },
        { x: cx + fw * 0.55, y: hairline.y - fh * 0.22 },
        extend(cheekR, 0.45, 0.1),
        { x: cheekR.x + fw * 0.4, y: chin.y + fh * len },
        { x: chin.x, y: chin.y + fh * (len + 0.05) },
        { x: cheekL.x - fw * 0.4, y: chin.y + fh * len },
        extend(cheekL, -0.45, 0.1),
      ]
    }
    case 'cloudbob':
    case 'lob': {
      const len = id === 'lob' ? 0.35 : 0.12
      return [
        { x: cx - fw * 0.6, y: hairline.y - fh * 0.28 },
        { x: cx, y: hairline.y - fh * 0.4 },
        { x: cx + fw * 0.6, y: hairline.y - fh * 0.28 },
        { x: cheekR.x + fw * 0.55, y: midY([cheekR, chin]) },
        { x: cheekR.x + fw * 0.35, y: chin.y + fh * len },
        { x: chin.x, y: chin.y + fh * (len + 0.08) },
        { x: cheekL.x - fw * 0.35, y: chin.y + fh * len },
        { x: cheekL.x - fw * 0.55, y: midY([cheekL, chin]) },
      ]
    }
    case 'sidepart': {
      return [
        { x: cx - fw * 0.15, y: hairline.y - fh * 0.18 },
        { x: cx + fw * 0.55, y: hairline.y - fh * 0.35 },
        { x: cheekR.x + fw * 0.5, y: cheekR.y },
        { x: cheekR.x + fw * 0.45, y: chin.y + fh * 0.85 },
        { x: chin.x + fw * 0.1, y: chin.y + fh * 0.9 },
        { x: cheekL.x - fw * 0.35, y: chin.y + fh * 0.7 },
        extend(cheekL, -0.4, 0.05),
        { x: cx - fw * 0.45, y: hairline.y },
      ]
    }
    case 'frenchcurl':
    case 'softcurl':
    case 'wave': {
      const amp = id === 'wave' ? 0.12 : 0.08
      const pts: Pt[] = [
        { x: cx - fw * 0.5, y: hairline.y - fh * 0.3 },
        { x: cx, y: hairline.y - fh * 0.38 },
        { x: cx + fw * 0.5, y: hairline.y - fh * 0.3 },
      ]
      for (let i = 0; i <= 6; i++) {
        const t = i / 6
        const y = cheekR.y + (chin.y + fh * 0.7 - cheekR.y) * t
        pts.push({ x: cheekR.x + fw * (0.45 + Math.sin(t * Math.PI * 3) * amp), y })
      }
      pts.push({ x: chin.x, y: chin.y + fh * 0.75 })
      for (let i = 6; i >= 0; i--) {
        const t = i / 6
        const y = cheekL.y + (chin.y + fh * 0.7 - cheekL.y) * t
        pts.push({ x: cheekL.x - fw * (0.45 + Math.sin(t * Math.PI * 3) * amp), y })
      }
      return pts
    }
    case 'wispy':
    case 'curtain':
    case 'fullbangs': {
      const depth = id === 'fullbangs' ? 0.22 : id === 'curtain' ? 0.18 : 0.14
      const gap = id === 'curtain' ? fw * 0.12 : 0
      const bangs: Pt[] = [
        { x: cheekL.x - fw * 0.15, y: hairline.y - fh * 0.15 },
        { x: cx - gap, y: hairline.y + fh * depth },
      ]
      if (gap) bangs.push({ x: cx + gap, y: hairline.y + fh * depth * 0.7 })
      bangs.push(
        { x: cheekR.x + fw * 0.15, y: hairline.y - fh * 0.15 },
        { x: cx + fw * 0.4, y: hairline.y - fh * 0.28 },
        { x: cx - fw * 0.4, y: hairline.y - fh * 0.28 },
      )
      // Also a soft back volume so bangs alone don't look floating
      const back = [
        { x: cheekL.x - fw * 0.4, y: cheekL.y },
        { x: cheekL.x - fw * 0.35, y: chin.y + fh * 0.4 },
        { x: chin.x, y: chin.y + fh * 0.45 },
        { x: cheekR.x + fw * 0.35, y: chin.y + fh * 0.4 },
        { x: cheekR.x + fw * 0.4, y: cheekR.y },
      ]
      return id === 'wispy' ? [...bangs.slice(0, 4), ...back] : [...bangs, ...back]
    }
    case 'volume':
    case 'silky': {
      return [
        { x: cx - fw * 0.65, y: hairline.y - fh * 0.35 },
        { x: cx, y: hairline.y - fh * (id === 'volume' ? 0.5 : 0.3) },
        { x: cx + fw * 0.65, y: hairline.y - fh * 0.35 },
        extend(cheekR, 0.5, 0.05),
        { x: cheekR.x + fw * 0.4, y: chin.y + fh * 0.7 },
        { x: chin.x, y: chin.y + fh * 0.75 },
        { x: cheekL.x - fw * 0.4, y: chin.y + fh * 0.7 },
        extend(cheekL, -0.5, 0.05),
      ]
    }
    case 'pixie': {
      return [
        { x: cx - fw * 0.45, y: hairline.y - fh * 0.22 },
        { x: cx, y: hairline.y - fh * 0.3 },
        { x: cx + fw * 0.45, y: hairline.y - fh * 0.22 },
        { x: cheekR.x + fw * 0.25, y: cheekR.y - fh * 0.05 },
        { x: cheekR.x + fw * 0.1, y: midY([cheekR, chin]) },
        { x: chin.x + fw * 0.05, y: chin.y - fh * 0.05 },
        { x: cheekL.x - fw * 0.1, y: midY([cheekL, chin]) },
        { x: cheekL.x - fw * 0.25, y: cheekL.y - fh * 0.05 },
      ]
    }
    default:
      return stylePath(f, 'longstraight')
  }
}

function faceHole(f: Face): Pt[] {
  // Slightly inset face oval so hair frames the face instead of covering it
  const o = oval(f)
  const cx = midX(o), cy = midY(o)
  return o.map(p => ({ x: cx + (p.x - cx) * 0.92, y: cy + (p.y - cy) * 0.92 }))
}

/** Draw hair overlay for the first face onto ctx (size w×h). */
export function drawHair(
  ctx: CanvasRenderingContext2D,
  faces: Face[],
  styleId: string,
  color: string,
  intensity: number, // 0..100
  w: number, h: number,
) {
  if (!faces.length || !styleId || styleId === 'none' || intensity <= 0) return
  const f = faces[0]
  const pts = stylePath(f, styleId)
  const hole = faceHole(f)
  const alpha = Math.min(1, intensity / 100) * 0.78
  ctx.save()
  // Clip out the face oval so skin/eyes stay visible, then paint soft hair
  ctx.beginPath()
  ctx.rect(0, 0, w, h)
  hole.forEach((p, i) => {
    const x = p.x * w, y = p.y * h
    if (i) ctx.lineTo(x, y); else ctx.moveTo(x, y)
  })
  ctx.closePath()
  ctx.clip('evenodd')

  ctx.globalAlpha = alpha
  ctx.fillStyle = color
  ctx.filter = `blur(${Math.max(3, Math.min(w, h) * 0.01)}px)`
  ctx.beginPath()
  pts.forEach((p, i) => {
    const x = p.x * w, y = p.y * h
    if (i) ctx.lineTo(x, y); else ctx.moveTo(x, y)
  })
  ctx.closePath()
  ctx.fill()

  // Soft highlight sheen near the crown
  ctx.filter = 'none'
  ctx.globalAlpha = alpha * 0.22
  ctx.fillStyle = '#ffffff'
  const top = L(f, IDX.forehead)
  const fw = Math.abs(L(f, IDX.cheekR).x - L(f, IDX.cheekL).x)
  ctx.beginPath()
  ctx.ellipse(top.x * w, (top.y - fw * 0.18) * h, fw * 0.32 * w, fw * 0.16 * h, 0, 0, Math.PI * 2)
  ctx.fill()
  ctx.restore()
}

export function findHair(id: string) { return HAIR_STYLES.find(h => h.id === id) }
