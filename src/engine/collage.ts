export interface Cell { x: number; y: number; w: number; h: number; rot?: number }
export interface Template { id: string; n: number; cells: Cell[]; free?: boolean }

const grid = (id: string, cols: number, rows: number): Template => {
  const cells: Cell[] = []
  for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) cells.push({ x: c / cols, y: r / rows, w: 1 / cols, h: 1 / rows })
  return { id, n: cols * rows, cells }
}
const T = (id: string, cells: Cell[]): Template => ({ id, n: cells.length, cells })

export const TEMPLATES: Template[] = [
  // 2
  grid('2h', 2, 1), grid('2v', 1, 2),
  T('2big-l', [{ x: 0, y: 0, w: .62, h: 1 }, { x: .62, y: 0, w: .38, h: 1 }]),
  T('2big-t', [{ x: 0, y: 0, w: 1, h: .62 }, { x: 0, y: .62, w: 1, h: .38 }]),
  // 3
  grid('3h', 3, 1), grid('3v', 1, 3),
  T('3l', [{ x: 0, y: 0, w: .6, h: 1 }, { x: .6, y: 0, w: .4, h: .5 }, { x: .6, y: .5, w: .4, h: .5 }]),
  T('3t', [{ x: 0, y: 0, w: 1, h: .6 }, { x: 0, y: .6, w: .5, h: .4 }, { x: .5, y: .6, w: .5, h: .4 }]),
  T('3r', [{ x: 0, y: 0, w: .4, h: .5 }, { x: 0, y: .5, w: .4, h: .5 }, { x: .4, y: 0, w: .6, h: 1 }]),
  // 4
  grid('4', 2, 2), grid('4h', 4, 1), grid('4v', 1, 4),
  T('4l', [{ x: 0, y: 0, w: .66, h: 1 }, { x: .66, y: 0, w: .34, h: 1 / 3 }, { x: .66, y: 1 / 3, w: .34, h: 1 / 3 }, { x: .66, y: 2 / 3, w: .34, h: 1 / 3 }]),
  T('4t', [{ x: 0, y: 0, w: 1, h: .66 }, { x: 0, y: .66, w: 1 / 3, h: .34 }, { x: 1 / 3, y: .66, w: 1 / 3, h: .34 }, { x: 2 / 3, y: .66, w: 1 / 3, h: .34 }]),
  T('4mag', [{ x: 0, y: 0, w: .5, h: .6 }, { x: .5, y: 0, w: .5, h: .4 }, { x: 0, y: .6, w: .5, h: .4 }, { x: .5, y: .4, w: .5, h: .6 }]),
  // 5
  T('5', [{ x: 0, y: 0, w: .5, h: .5 }, { x: .5, y: 0, w: .5, h: .5 }, { x: 0, y: .5, w: 1 / 3, h: .5 }, { x: 1 / 3, y: .5, w: 1 / 3, h: .5 }, { x: 2 / 3, y: .5, w: 1 / 3, h: .5 }]),
  T('5c', [{ x: 0, y: 0, w: .35, h: .5 }, { x: 0, y: .5, w: .35, h: .5 }, { x: .35, y: 0, w: .3, h: 1 }, { x: .65, y: 0, w: .35, h: .5 }, { x: .65, y: .5, w: .35, h: .5 }]),
  T('5big', [{ x: 0, y: 0, w: .6, h: .6 }, { x: .6, y: 0, w: .4, h: .3 }, { x: .6, y: .3, w: .4, h: .3 }, { x: 0, y: .6, w: .5, h: .4 }, { x: .5, y: .6, w: .5, h: .4 }]),
  // 6
  grid('6', 3, 2), grid('6v', 2, 3),
  T('6big', [{ x: 0, y: 0, w: .66, h: .66 }, { x: .66, y: 0, w: .34, h: .33 }, { x: .66, y: .33, w: .34, h: .33 }, { x: 0, y: .66, w: .33, h: .34 }, { x: .33, y: .66, w: .33, h: .34 }, { x: .66, y: .66, w: .34, h: .34 }]),
  // 7
  T('7', [{ x: 0, y: 0, w: .5, h: .4 }, { x: .5, y: 0, w: .5, h: .4 }, { x: 0, y: .4, w: 1 / 3, h: .3 }, { x: 1 / 3, y: .4, w: 1 / 3, h: .3 }, { x: 2 / 3, y: .4, w: 1 / 3, h: .3 }, { x: 0, y: .7, w: .5, h: .3 }, { x: .5, y: .7, w: .5, h: .3 }]),
  // 8
  grid('8', 4, 2), grid('8v', 2, 4),
  // 9
  grid('9', 3, 3),
  // strips
  T('strip3', [{ x: .15, y: .02, w: .7, h: .31 }, { x: .15, y: .345, w: .7, h: .31 }, { x: .15, y: .67, w: .7, h: .31 }]),
  T('strip4', [{ x: .2, y: .01, w: .6, h: .235 }, { x: .2, y: .255, w: .6, h: .235 }, { x: .2, y: .5, w: .6, h: .235 }, { x: .2, y: .745, w: .6, h: .235 }]),
  // polaroid scatter
  T('polaroid2', [{ x: .08, y: .12, w: .5, h: .5, rot: -8 }, { x: .42, y: .38, w: .5, h: .5, rot: 6 }]),
  T('polaroid3', [{ x: .05, y: .05, w: .45, h: .42, rot: -7 }, { x: .5, y: .12, w: .45, h: .42, rot: 5 }, { x: .25, y: .52, w: .5, h: .45, rot: -3 }]),
  { id: 'free', n: 0, cells: [], free: true },
]

export const ASPECTS: [string, number][] = [['1:1', 1], ['4:5', 4 / 5], ['3:4', 3 / 4], ['9:16', 9 / 16], ['4:3', 4 / 3], ['16:9', 16 / 9]]
export const BGS = ['#ffffff', '#000000', '#f2efea', '#f3b3a6', '#fbe3dc', '#e8f1ee', '#dfe7f5', '#f5e9c9',
  'linear-gradient(135deg,#f3b3a6,#fbe3dc)', 'linear-gradient(135deg,#8fd3c2,#dfe7f5)', 'linear-gradient(180deg,#ffd6e0,#c8e7ff)', 'linear-gradient(135deg,#1e1e23,#3a3a42)', 'blur']

export function templatesFor(n: number) { return TEMPLATES.filter(t => t.n === n || t.free) }
