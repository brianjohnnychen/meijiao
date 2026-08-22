import type { Project } from './store'
let pending: { file?: File; project?: Project; files?: File[] } | null = null
export const setPending = (p: typeof pending) => { pending = p }
export const takePending = () => { const p = pending; pending = null; return p }
