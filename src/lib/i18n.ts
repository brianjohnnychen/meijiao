import { useSyncExternalStore } from 'react'

export type Lang = 'zh' | 'en'
const KEY = 'mj.lang'
let lang: Lang = (localStorage.getItem(KEY) as Lang) || (navigator.language.startsWith('zh') ? 'zh' : 'en')
const subs = new Set<() => void>()
export function setLang(l: Lang) { lang = l; localStorage.setItem(KEY, l); subs.forEach(f => f()) }
export function useLang(): [Lang, (l: Lang) => void] {
  const l = useSyncExternalStore(cb => { subs.add(cb); return () => subs.delete(cb) }, () => lang)
  return [l, setLang]
}

const dict = {
  appName: ['美蕉', 'Meijiao'],
  tagline: ['無廣告的修圖', 'Photo editing without ads'],
  edit: ['修圖', 'Edit'], collage: ['拼圖', 'Collage'], camera: ['相機', 'Camera'],
  recent: ['最近作品', 'Recent'], empty: ['還沒有作品。選一張照片開始。', 'Nothing yet. Pick a photo to start.'],
  pickPhoto: ['選擇照片', 'Choose photo'], pickPhotos: ['選擇照片（2–9 張）', 'Choose 2–9 photos'],
  save: ['儲存', 'Save'], saved: ['已儲存', 'Saved'], share: ['分享', 'Share'], export: ['匯出', 'Export'],
  undo: ['復原', 'Undo'], redo: ['重做', 'Redo'], reset: ['重設', 'Reset'], done: ['完成', 'Done'], cancel: ['取消', 'Cancel'],
  compare: ['按住比較', 'Hold to compare'], back: ['返回', 'Back'], delete: ['刪除', 'Delete'],
  signIn: ['登入', 'Sign in'], signOut: ['登出', 'Sign out'], signInHint: ['登入後作品會同步到雲端。不登入也能完整使用。', 'Sign in to sync across devices. Everything works without it.'],
  email: ['電子郵件', 'Email'], password: ['密碼', 'Password'], signUp: ['註冊', 'Create account'], sendLink: ['寄送登入連結', 'Email me a link'], linkSent: ['已寄出，請查看信箱。', 'Sent. Check your inbox.'],
  guest: ['訪客', 'Guest'], settings: ['設定', 'Settings'], language: ['語言', 'Language'],
  // tool groups
  g_adjust: ['調整', 'Adjust'], g_filter: ['濾鏡', 'Filters'], g_beauty: ['美顏', 'Beauty'], g_reshape: ['塑形', 'Reshape'], g_makeup: ['美妝', 'Makeup'],
  g_crop: ['裁剪', 'Crop'], g_text: ['文字', 'Text'], g_sticker: ['貼紙', 'Stickers'], g_frame: ['邊框', 'Frame'], g_blur: ['虛化', 'Blur'], g_draw: ['塗鴉', 'Doodle'],
  g_slim: ['瘦臉瘦身', 'Slim'], g_heal: ['消除痘斑', 'Heal spots'], g_hair: ['髮型', 'Hairstyle'],
  // adjust
  brightness: ['亮度', 'Brightness'], contrast: ['對比', 'Contrast'], saturation: ['飽和', 'Saturation'], warmth: ['色溫', 'Warmth'], tint: ['色調', 'Tint'],
  highlights: ['亮部', 'Highlights'], shadows: ['暗部', 'Shadows'], sharpen: ['銳化', 'Sharpen'], vignette: ['暗角', 'Vignette'], grain: ['顆粒', 'Grain'], fade: ['褪色', 'Fade'],
  autofix: ['一鍵修正', 'Auto fix'], intensity: ['強度', 'Intensity'],
  // beauty
  smooth: ['磨皮', 'Smooth'], brighten: ['美白', 'Brighten'], evenTone: ['均勻膚色', 'Even tone'], eyeBright: ['亮眼', 'Bright eyes'], teeth: ['美牙', 'Whiten teeth'], darkCircle: ['去黑眼圈', 'Dark circles'],
  faceSlim: ['瘦臉', 'Face slim'], jaw: ['下顎', 'Jaw'], chin: ['下巴', 'Chin'], forehead: ['額頭', 'Forehead'], noseSlim: ['瘦鼻', 'Nose slim'], noseLen: ['鼻長', 'Nose length'],
  eyeSize: ['大眼', 'Eye size'], eyeDist: ['眼距', 'Eye distance'], mouth: ['嘴型', 'Mouth'], lips: ['豐唇', 'Lips'],
  lipstick: ['口紅', 'Lipstick'], blush: ['腮紅', 'Blush'], eyeshadow: ['眼影', 'Eyeshadow'], eyeliner: ['眼線', 'Eyeliner'], brows: ['眉毛', 'Brows'], contour: ['修容', 'Contour'],
  noFace: ['沒有偵測到人臉', 'No face detected'], detecting: ['偵測人臉中…', 'Finding faces…'], loadingModel: ['載入美顏引擎…', 'Loading beauty engine…'],
  // crop
  free: ['自由', 'Free'], rotate: ['旋轉', 'Rotate'], flipH: ['水平翻轉', 'Flip'], straighten: ['拉直', 'Straighten'],
  // text
  addText: ['新增文字', 'Add text'], typeHere: ['輸入文字', 'Type here'], size: ['大小', 'Size'], color: ['顏色', 'Color'], outline: ['外框', 'Outline'],
  // blur
  radial: ['圓形', 'Radial'], linear: ['線性', 'Linear'], portrait: ['背景虛化', 'Portrait'],
  // collage
  layout: ['版型', 'Layout'], border: ['邊框', 'Border'], gap: ['間距', 'Gap'], radius: ['圓角', 'Corners'], bg: ['背景', 'Background'], freeform: ['自由拼貼', 'Freeform'], swapHint: ['點兩格交換，雙指縮放', 'Tap two cells to swap, pinch to zoom'],
  exportSize: ['匯出尺寸', 'Export size'],
  exporting: ['匯出中…', 'Exporting…'], exported: ['已匯出', 'Exported'], frameMode: ['框', 'Frame'], photoMode: ['照片', 'Photo'], discardCollage: ['離開後這個拼圖不會保留。確定離開？', 'This collage is not saved. Leave anyway?'],
  swap: ['交換', 'Swap'], swapTarget: ['點選要交換的另一格', 'Tap the cell to swap with'],
  gridHint: ['點選格子，拖曳移動，雙指縮放', 'Tap a cell · drag to pan · pinch to zoom'], freeHint: ['拖曳移動，雙指縮放與旋轉', 'Drag to move · pinch to resize · twist to rotate'],
  mosaic: ['馬賽克', 'Mosaic'], liveBeauty: ['即時美顏', 'Live beauty'], discard: ['放棄未儲存的修改？', 'Discard unsaved changes?'], deleteConfirm: ['刪除這個作品？', 'Delete this project?'],
  fr_none: ['無', 'None'], fr_white: ['白邊', 'White'], fr_black: ['黑邊', 'Black'], fr_polaroid: ['拍立得', 'Instant'], fr_film: ['底片', 'Film'], fr_rounded: ['圓角', 'Rounded'],
  cloudOff: ['此版本未設定雲端同步。', 'Cloud sync is not configured on this build.'],
  // filters categories
  f_film: ['底片', 'Film'], f_ccd: ['CCD', 'Digicam'], f_portrait: ['人像', 'Portrait'], f_food: ['美食', 'Food'], f_land: ['風景', 'Landscape'], f_bw: ['黑白', 'B&W'], f_vintage: ['復古', 'Vintage'], f_none: ['原圖', 'Original'],
  // slim / liquify
  slimFace: ['瘦臉', 'Face slim'], slimBody: ['瘦身', 'Body slim'], liquifyBrush: ['塑形筆', 'Liquify'],
  pushMode: ['推移', 'Push'], pinchMode: ['擠壓', 'Pinch'], brushSize: ['筆刷大小', 'Brush size'], brushStrength: ['強度', 'Strength'],
  slimHint: ['拖曳擠壓腰線、手臂或下顎', 'Drag to slim waist, arms, or jaw'],
  // heal
  healTap: ['點選消除', 'Tap to heal'], healBrush: ['消除筆', 'Heal brush'], autoHeal: ['自動偵測', 'Auto detect'],
  healHint: ['點痘斑或拖曳塗抹消除', 'Tap spots or brush to heal'], healStrength: ['範圍', 'Size'],
  // hair
  hairNone: ['原髮型', 'Original'], hairColor: ['髮色', 'Hair color'], hairIntensity: ['自然度', 'Blend'],
  hairHint: ['選擇髮型預覽（裝置端疊加，免付費）', 'Pick a style preview (on-device overlay, free)'],
  hairPopular: ['超人氣', 'Popular'], hairTexture: ['髮質', 'Texture'], hairBangs: ['瀏海', 'Bangs'],
  hairCurly: ['捲髮', 'Curly'], hairStraight: ['直髮', 'Straight'], hairShort: ['短髮', 'Short'],
} as const

export type TKey = keyof typeof dict
export function t(k: TKey, l: Lang = lang) { return dict[k][l === 'zh' ? 0 : 1] }
export function useT() { const [l] = useLang(); return (k: TKey) => t(k, l) }
