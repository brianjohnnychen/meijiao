import type { Adjust } from './types'

// A filter = adjustment deltas + split-tone (shadow/highlight tint, 0..1 rgb) + optional curve lift.
export interface Filter {
  id: string; cat: 'f_film' | 'f_ccd' | 'f_portrait' | 'f_food' | 'f_land' | 'f_bw' | 'f_vintage'
  name: [string, string]
  adj: Partial<Adjust>
  shadowTint?: [number, number, number]; highlightTint?: [number, number, number]; tintAmt?: number
  mono?: number // 0..1
}

const F = (id: string, cat: Filter['cat'], zh: string, en: string, adj: Partial<Adjust>, extra: Partial<Filter> = {}): Filter =>
  ({ id, cat, name: [zh, en], adj, ...extra })

export const FILTERS: Filter[] = [
  // Film
  F('portra', 'f_film', '柔光', 'Portra', { warmth: 18, saturation: -8, contrast: -6, fade: 14 }, { shadowTint: [0.30, 0.26, 0.22], highlightTint: [1, 0.96, 0.90], tintAmt: 0.35 }),
  F('fuji', 'f_film', '富士綠', 'Fuji', { contrast: 8, saturation: 6, tint: -10 }, { shadowTint: [0.18, 0.28, 0.26], highlightTint: [0.98, 1, 0.96], tintAmt: 0.3 }),
  F('kodak', 'f_film', '金黃', 'Gold', { warmth: 30, contrast: 10, saturation: 10 }, { highlightTint: [1, 0.92, 0.78], tintAmt: 0.35 }),
  F('cine', 'f_film', '電影', 'Cine', { contrast: 14, saturation: -12, fade: 6 }, { shadowTint: [0.12, 0.20, 0.30], highlightTint: [1, 0.94, 0.84], tintAmt: 0.45 }),
  F('pastel', 'f_film', '粉彩', 'Pastel', { brightness: 10, contrast: -18, saturation: -10, fade: 22 }, { highlightTint: [1, 0.95, 0.97], tintAmt: 0.3 }),
  F('velvia', 'f_film', '濃郁', 'Velvia', { contrast: 18, saturation: 28, shadows: -6 }),
  // CCD / digicam
  F('ccd1', 'f_ccd', 'CCD 暖', 'CCD warm', { warmth: 20, saturation: 18, contrast: 12, sharpen: 25, grain: 8 }, { highlightTint: [1, 0.95, 0.85], tintAmt: 0.25 }),
  F('ccd2', 'f_ccd', 'CCD 冷', 'CCD cool', { warmth: -14, saturation: 14, contrast: 14, sharpen: 25, grain: 8 }, { shadowTint: [0.16, 0.22, 0.34], tintAmt: 0.3 }),
  F('flash', 'f_ccd', '閃光', 'Flash', { brightness: 8, contrast: 24, saturation: 8, highlights: 12, vignette: 22, sharpen: 20 }),
  F('y2k', 'f_ccd', 'Y2K', 'Y2K', { saturation: 24, contrast: 10, tint: 12, grain: 10 }, { shadowTint: [0.20, 0.16, 0.30], highlightTint: [0.95, 1, 1], tintAmt: 0.3 }),
  F('night', 'f_ccd', '夜拍', 'Night', { brightness: -6, contrast: 16, saturation: 12, grain: 14, vignette: 18 }, { shadowTint: [0.10, 0.12, 0.26], tintAmt: 0.35 }),
  // Portrait
  F('milk', 'f_portrait', '牛奶', 'Milk', { brightness: 12, contrast: -12, saturation: -6, fade: 18, warmth: 6 }),
  F('peach', 'f_portrait', '蜜桃', 'Peach', { brightness: 6, saturation: 8, warmth: 14, tint: 8, contrast: -4 }, { highlightTint: [1, 0.92, 0.88], tintAmt: 0.3 }),
  F('cream', 'f_portrait', '奶油', 'Cream', { brightness: 8, contrast: -8, warmth: 10, fade: 10, highlights: -8 }, { highlightTint: [1, 0.97, 0.90], tintAmt: 0.35 }),
  F('rose', 'f_portrait', '玫瑰', 'Rose', { saturation: 4, tint: 16, contrast: -2, fade: 8 }, { shadowTint: [0.30, 0.22, 0.26], tintAmt: 0.3 }),
  F('clean', 'f_portrait', '清透', 'Clean', { brightness: 4, contrast: 4, saturation: -4, sharpen: 10, warmth: -4 }),
  F('soft', 'f_portrait', '柔霧', 'Soft', { contrast: -16, fade: 24, brightness: 6, saturation: -10 }),
  // Food
  F('yum', 'f_food', '美味', 'Yum', { warmth: 16, saturation: 22, contrast: 12, sharpen: 15, shadows: 6 }),
  F('fresh', 'f_food', '鮮', 'Fresh', { brightness: 6, saturation: 18, contrast: 6, warmth: -4, sharpen: 10 }),
  F('cafe', 'f_food', '咖啡館', 'Café', { warmth: 22, contrast: 8, saturation: -4, vignette: 14, fade: 6 }, { shadowTint: [0.26, 0.20, 0.14], tintAmt: 0.3 }),
  F('bake', 'f_food', '烘焙', 'Bakery', { warmth: 28, brightness: 4, saturation: 12, highlights: -6 }),
  // Landscape
  F('vivid', 'f_land', '鮮豔', 'Vivid', { saturation: 30, contrast: 16, sharpen: 20 }),
  F('sky', 'f_land', '晴空', 'Sky', { saturation: 16, contrast: 10, warmth: -10, highlights: -10 }, { shadowTint: [0.14, 0.20, 0.30], tintAmt: 0.25 }),
  F('forest', 'f_land', '森林', 'Forest', { saturation: 12, contrast: 12, warmth: 6, tint: -14, shadows: -8 }),
  F('sunset', 'f_land', '夕陽', 'Sunset', { warmth: 34, saturation: 20, contrast: 10 }, { shadowTint: [0.32, 0.16, 0.26], highlightTint: [1, 0.86, 0.66], tintAmt: 0.45 }),
  F('teal', 'f_land', '青橙', 'Teal&orange', { contrast: 14, saturation: 8 }, { shadowTint: [0.08, 0.26, 0.32], highlightTint: [1, 0.84, 0.66], tintAmt: 0.55 }),
  // B&W
  F('mono', 'f_bw', '黑白', 'Mono', { contrast: 10 }, { mono: 1 }),
  F('noir', 'f_bw', '黑色電影', 'Noir', { contrast: 34, shadows: -12, vignette: 28, grain: 10 }, { mono: 1 }),
  F('silver', 'f_bw', '銀鹽', 'Silver', { contrast: 4, fade: 12, brightness: 6, grain: 14 }, { mono: 1 }),
  F('sepia', 'f_bw', '懷舊褐', 'Sepia', { contrast: 6, fade: 8 }, { mono: 1, shadowTint: [0.28, 0.20, 0.12], highlightTint: [1, 0.92, 0.78], tintAmt: 0.6 }),
  F('matte', 'f_bw', '霧面', 'Matte', { contrast: -10, fade: 26 }, { mono: 1 }),
  // Vintage
  F('v70', 'f_vintage', '70s', '70s', { warmth: 22, saturation: -14, contrast: -6, fade: 18, vignette: 16, grain: 12 }, { shadowTint: [0.30, 0.22, 0.12], highlightTint: [1, 0.90, 0.70], tintAmt: 0.5 }),
  F('v80', 'f_vintage', '80s', '80s', { saturation: 14, contrast: 12, tint: 10, grain: 10, fade: 6 }, { shadowTint: [0.24, 0.12, 0.30], highlightTint: [1, 0.92, 0.80], tintAmt: 0.4 }),
  F('v90', 'f_vintage', '90s', '90s', { warmth: 8, saturation: -4, contrast: 6, grain: 16, vignette: 12, fade: 10 }),
  F('polar', 'f_vintage', '拍立得', 'Instant', { brightness: 6, contrast: -8, saturation: -8, warmth: 10, fade: 20, vignette: 10 }, { highlightTint: [1, 0.96, 0.86], tintAmt: 0.3 }),
  F('faded', 'f_vintage', '褪色', 'Faded', { fade: 34, contrast: -14, saturation: -18, warmth: 6 }),
  F('lomo', 'f_vintage', 'LOMO', 'Lomo', { saturation: 26, contrast: 22, vignette: 40, warmth: 6 }, { shadowTint: [0.10, 0.18, 0.24], tintAmt: 0.3 }),
  F('dust', 'f_vintage', '舊照', 'Old photo', { warmth: 18, saturation: -24, contrast: -4, fade: 22, grain: 22, vignette: 20 }, { shadowTint: [0.30, 0.24, 0.16], highlightTint: [0.98, 0.92, 0.80], tintAmt: 0.5 }),
  F('cross', 'f_vintage', '正沖負', 'X-process', { contrast: 20, saturation: 16, tint: -8 }, { shadowTint: [0.10, 0.22, 0.14], highlightTint: [1, 0.94, 0.70], tintAmt: 0.5 }),
]

export const FILTER_CATS = ['f_film', 'f_ccd', 'f_portrait', 'f_food', 'f_land', 'f_bw', 'f_vintage'] as const
export const findFilter = (id: string) => FILTERS.find(f => f.id === id)
