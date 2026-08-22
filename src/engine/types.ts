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
})

export type Landmark = { x: number; y: number; z: number }
export type Face = Landmark[] // 478 points, normalised 0..1 in source image space
