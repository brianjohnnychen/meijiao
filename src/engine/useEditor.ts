import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { defaultState, type EditState, type Face } from './types'
import { Renderer } from './gl'
import { combineWarpOps, buildMasks, type WarpOp } from './facegeom'
import { detectFaces } from './face'
import { drawOverlay, composite } from './overlay'

export function useEditor() {
  const glRef = useRef<HTMLCanvasElement>(null)
  const ovRef = useRef<HTMLCanvasElement>(null)
  const rendererRef = useRef<Renderer | null>(null)
  const srcRef = useRef<ImageBitmap | null>(null)
  const [state, setStateRaw] = useState<EditState>(defaultState)
  const [hist, setHist] = useState<{ past: EditState[]; future: EditState[] }>({ past: [], future: [] })
  const [faces, setFaces] = useState<Face[] | null>(null) // null = not run yet
  const [faceStatus, setFaceStatus] = useState<'idle' | 'loading' | 'done' | 'none' | 'error'>('idle')
  const [faceError, setFaceError] = useState<string | null>(null)
  const [viewSize, setViewSize] = useState({ w: 0, h: 0 })
  const [loaded, setLoaded] = useState(false)
  const [showOriginal, setShowOriginal] = useState(false)
  const stateRef = useRef(state); stateRef.current = state
  const facesRef = useRef(faces); facesRef.current = faces
  const maxSideRef = useRef(1200)
  const viewFullRef = useRef(false) // crop mode: show whole oriented image

  // --- source ---
  const load = useCallback(async (bmp: ImageBitmap) => {
    srcRef.current = bmp
    if (!rendererRef.current && glRef.current) rendererRef.current = new Renderer(glRef.current)
    rendererRef.current!.setSource(bmp)
    rendererRef.current!.setMasks(null)
    setFaces(null); setFaceStatus('idle')
    setStateRaw(defaultState()); setHist({ past: [], future: [] })
    setLoaded(true)
  }, [])

  // --- faces (lazy: only when a beauty/reshape/makeup/slim/hair tool is opened) ---
  const ensureFaces = useCallback(async () => {
    if (faces || faceStatus === 'loading' || !srcRef.current) return
    setFaceStatus('loading')
    try {
      const fs = await detectFaces(srcRef.current)
      setFaces(fs)
      setFaceStatus(fs.length ? 'done' : 'none')
    } catch (e) { console.error(e); setFaceError(String((e as Error)?.message ?? e).slice(0, 160)); setFaceStatus('error') }
  }, [faces, faceStatus])

  const ops: WarpOp[] = useMemo(() => {
    const r = rendererRef.current
    if (!r) return []
    const asp = r.srcW / r.srcH
    return combineWarpOps(faces, state.reshape, state.slim, state.liquify, asp)
  }, [faces, state.reshape, state.slim, state.liquify])

  // rebuild masks when faces or contour toggle change
  const contourOn = state.makeup.contour > 0
  useEffect(() => {
    const r = rendererRef.current; if (!r) return
    if (!faces?.length) { r.setMasks(null); return }
    const k = Math.min(1, 1024 / Math.max(r.srcW, r.srcH))
    r.setMasks(buildMasks(faces, Math.round(r.srcW * k), Math.round(r.srcH * k), { ...stateRef.current.makeup, contour: contourOn ? 1 : 0 }))
    scheduleRender()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [faces, contourOn])

  // --- rendering (rAF-coalesced) ---
  const pending = useRef(false)
  const scheduleRender = useCallback(() => {
    if (pending.current) return
    pending.current = true
    requestAnimationFrame(() => {
      pending.current = false
      const r = rendererRef.current; if (!r || !loaded) return
      let s = showOriginal ? { ...defaultState(), crop: stateRef.current.crop } : stateRef.current
      if (viewFullRef.current) s = { ...s, crop: { ...s.crop, x: 0, y: 0, w: 1, h: 1 } }
      const { w, h } = r.outputSize(s, maxSideRef.current)
      r.render(s, showOriginal ? [] : opsRef.current, w, h)
      if (ovRef.current) {
        const ov = ovRef.current
        if (ov.width !== w || ov.height !== h) { ov.width = w; ov.height = h }
        const ovState = showOriginal
          ? { ...s, texts: [], stickers: [], strokes: [], heals: [], hair: { ...s.hair, id: 'none' }, liquify: [] }
          : s
        drawOverlay(ov.getContext('2d')!, ovState, w, h, r.canvas, true, showOriginal ? null : facesRef.current)
      }
      setViewSize(v => (v.w === w && v.h === h) ? v : { w, h })
    })
  }, [loaded, showOriginal])
  const opsRef = useRef(ops); opsRef.current = ops
  useEffect(() => { scheduleRender() }, [state, ops, scheduleRender, showOriginal, faces])

  // --- state + history ---
  const commit = useCallback((next: EditState) => {
    setHist(h => ({ past: [...h.past.slice(-40), stateRef.current], future: [] }))
    setStateRaw(next)
  }, [])
  /** Live update while dragging (no history entry). */
  const preview = useCallback((next: EditState) => setStateRaw(next), [])
  const undo = useCallback(() => setHist(h => {
    if (!h.past.length) return h
    const prev = h.past[h.past.length - 1]; const cur = stateRef.current
    setStateRaw(prev); return { past: h.past.slice(0, -1), future: [cur, ...h.future] }
  }), [])
  const redo = useCallback(() => setHist(h => {
    if (!h.future.length) return h
    const nx = h.future[0]; const cur = stateRef.current
    setStateRaw(nx); return { past: [...h.past, cur], future: h.future.slice(1) }
  }), [])

  // --- export at full resolution ---
  const exportCanvas = useCallback((maxSide = 4096) => {
    const r = rendererRef.current; if (!r) return null
    const { w, h } = r.outputSize(stateRef.current, maxSide)
    r.render(stateRef.current, opsRef.current, w, h)
    const out = composite(r.canvas, stateRef.current, facesRef.current)
    scheduleRender() // restore preview size
    return out
  }, [scheduleRender])

  useEffect(() => () => { rendererRef.current?.dispose(); srcRef.current?.close() }, [])

  return { glRef, ovRef, state, commit, preview, undo, redo, canUndo: hist.past.length > 0, canRedo: hist.future.length > 0,
    load, loaded, faces, faceStatus, faceError, ensureFaces, viewSize, exportCanvas, setShowOriginal, showOriginal, srcRef, setMaxSide: (n: number) => { maxSideRef.current = n; scheduleRender() },
    setViewFull: (b: boolean) => { viewFullRef.current = b; scheduleRender() }, rerender: scheduleRender }
}
export type Editor = ReturnType<typeof useEditor>
