// All values are -100..100 unless noted. 0 = no change.
export interface Adjust {
  brightness: number; contrast: number; saturation: number; warmth: number; tint: number
  highlights: number; shadows: number; sharpen: number; vignette: number; grain: number; fade: number
}
export interface Beauty {
  smooth: number; brighten: number; evenTone: number; eyeBright: number; teeth: number; darkCircle: number
}
export interface Reshape {
  faceSlim: number; jaw: number; chin: number; forehead: number; noseSlim: number; noseLen: number
  eyeSize: number; eyeDist: number; mouth: number; lips: number
}
export interface Makeup {
  lipstick: number; lipstickColor: string
  blush: number; blushColor: string
  eyeshadow: number; eyeshadowColor: string
  eyeliner: number
  brows: number
  contour: number
}
export interface Crop { x: number; y: number; w: number; h: number; rotate: number; flipH: boolean; straighten: number } // x,y,w,h normalised 0..1 of source
export interface BlurFx { mode: 'none' | 'radial' | 'linear' | 'portrait'; amount: number; cx: number; cy: number; size: number; angle: number }
export interface TextItem { id: string; text: string; x: number; y: number; size: number; color: string; outline: string; font: string; rotate: number }
export interface StickerItem { id: string; emoji: string; x: number; y: number; size: number; rotate: number }
export interface Stroke { color: string; width: number; mosaic: boolean; points: [number, number][] }
export interface Frame { id: 'none' | 'white' | 'black' | 'polaroid' | 'film' | 'rounded'; size: number }

/** Manual liquify brush strokes (face/body slimming). Coords normalised 0..1 in source space. */
export interface LiquifyStroke {
  mode: 'push' | 'pinch'
  size: number   // brush radius as fraction of min side (0.02..0.2)
  strength: number // 0..100
  points: [number, number][]
}

export interface HealStamp { x: number; y: number; r: number }

export interface Slim {
  face: number  // 0..100 — drives reshape-like V-line slim
  body: number  // 0..100 — waist / torso squeeze below chin
}

export interface Hair {
  id: string      // 'none' | HAIR_STYLES id
  intensity: number // 0..100
  color: string
}

export interface EditState {
  adjust: Adjust
  filter: { id: string; intensity: number }
  beauty: Beauty
  reshape: Reshape
  makeup: Makeup
  crop: Crop
  blur: BlurFx
  texts: TextItem[]
  stickers: StickerItem[]
  strokes: Stroke[]
  frame: Frame
  slim: Slim
  liquify: LiquifyStroke[]
  heals: HealStamp[]
  hair: Hair
}

export const defaultState = (): EditState => ({
  adjust: { brightness: 0, contrast: 0, saturation: 0, warmth: 0, tint: 0, highlights: 0, shadows: 0, sharpen: 0, vignette: 0, grain: 0, fade: 0 },
  filter: { id: 'none', intensity: 100 },
  beauty: { smooth: 0, brighten: 0, evenTone: 0, eyeBright: 0, teeth: 0, darkCircle: 0 },
  reshape: { faceSlim: 0, jaw: 0, chin: 0, forehead: 0, noseSlim: 0, noseLen: 0, eyeSize: 0, eyeDist: 0, mouth: 0, lips: 0 },
  makeup: { lipstick: 0, lipstickColor: '#c8425a', blush: 0, blushColor: '#f08a8a', eyeshadow: 0, eyeshadowColor: '#b57a6a', eyeliner: 0, brows: 0, contour: 0 },
  crop: { x: 0, y: 0, w: 1, h: 1, rotate: 0, flipH: false, straighten: 0 },
  blur: { mode: 'none', amount: 50, cx: 0.5, cy: 0.5, size: 0.35, angle: 0 },
  texts: [], stickers: [], strokes: [],
  frame: { id: 'none', size: 4 },
  slim: { face: 0, body: 0 },
  liquify: [],
  heals: [],
  hair: { id: 'none', intensity: 70, color: '#1c1410' },
})

export type Landmark = { x: number; y: number; z: number }
export type Face = Landmark[] // 478 points, normalised 0..1 in source image space

/** Merge older saved projects that lack slim/liquify/heals/hair. */
export function hydrateState(partial?: Partial<EditState> | null): EditState {
  const d = defaultState()
  if (!partial || !partial.adjust) return d
  return {
    ...d,
    ...partial,
    adjust: { ...d.adjust, ...partial.adjust },
    beauty: { ...d.beauty, ...partial.beauty },
    reshape: { ...d.reshape, ...partial.reshape },
    makeup: { ...d.makeup, ...partial.makeup },
    crop: { ...d.crop, ...partial.crop },
    blur: { ...d.blur, ...partial.blur },
    frame: { ...d.frame, ...partial.frame },
    filter: { ...d.filter, ...partial.filter },
    texts: partial.texts ?? [],
    stickers: partial.stickers ?? [],
    strokes: partial.strokes ?? [],
    slim: { ...d.slim, ...partial.slim },
    liquify: partial.liquify ?? [],
    heals: partial.heals ?? [],
    hair: { ...d.hair, ...partial.hair },
  }
}
