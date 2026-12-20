import { useEffect, useRef, useState, type PointerEvent as RPE } from 'react'
import { useNavigate } from 'react-router-dom'
import { useEditor } from '../engine/useEditor'
import { defaultState, hydrateState, type EditState, type Adjust, type Beauty, type Reshape, type Makeup, type LiquifyStroke } from '../engine/types'
import { FILTERS, FILTER_CATS } from '../engine/filters'
import { HAIR_STYLES, HAIR_CATS, HAIR_COLORS, findHair, type HairCat } from '../engine/hair'
import { autoDetectBlemishes } from '../engine/heal'
import { Slider, Swatch, Row, Chip, IconBtn, Toast, ColorRow } from '../components/ui'
import { useT, useLang, type TKey } from '../lib/i18n'
import { fileToBitmap, thumbOf, canvasToBlob, downloadOrShare, pickFiles } from '../lib/image'
import { takePending } from '../lib/pending'
import { saveProject, loadOriginal } from '../lib/store'
import { useUser } from '../lib/supabase'

type Tool = 'g_adjust' | 'g_filter' | 'g_beauty' | 'g_reshape' | 'g_makeup' | 'g_crop' | 'g_blur' | 'g_text' | 'g_sticker' | 'g_draw' | 'g_frame' | 'g_slim' | 'g_heal' | 'g_hair'
const TOOLS: { id: Tool; icon: string }[] = [
  { id: 'g_beauty', icon: '✨' }, { id: 'g_slim', icon: '🫧' }, { id: 'g_heal', icon: '🩹' }, { id: 'g_hair', icon: '💇' },
  { id: 'g_reshape', icon: '🪞' }, { id: 'g_makeup', icon: '💄' }, { id: 'g_filter', icon: '🎞️' }, { id: 'g_adjust', icon: '🎚️' },
  { id: 'g_crop', icon: '⌗' }, { id: 'g_blur', icon: '◐' }, { id: 'g_text', icon: 'T' }, { id: 'g_sticker', icon: '🧸' }, { id: 'g_draw', icon: '✏️' }, { id: 'g_frame', icon: '▣' },
]
const ADJ: (keyof Adjust)[] = ['brightness', 'contrast', 'saturation', 'warmth', 'tint', 'highlights', 'shadows', 'sharpen', 'vignette', 'grain', 'fade']
const BEAUTY: (keyof Beauty)[] = ['smooth', 'brighten', 'evenTone', 'eyeBright', 'teeth', 'darkCircle']
const RESHAPE: (keyof Reshape)[] = ['faceSlim', 'jaw', 'chin', 'forehead', 'noseSlim', 'noseLen', 'eyeSize', 'eyeDist', 'mouth', 'lips']
const MAKEUP: (keyof Makeup)[] = ['lipstick', 'blush', 'eyeshadow', 'eyeliner', 'brows', 'contour']
const LIP_COLORS = ['#c8425a', '#e0515f', '#b0263f', '#d98a7a', '#f08a8a', '#8c2a3c', '#e8b3a5', '#c56b7f']
const BLUSH_COLORS = ['#f08a8a', '#f3b3a6', '#e8a3b8', '#f5a784', '#e27d93', '#f0c9c0']
const SHADOW_COLORS = ['#b57a6a', '#c9a27a', '#8e6e8d', '#c37c7f', '#7a6a5a', '#d4a59a', '#6a7aa0', '#a0703a']
const EMOJI = ['❤️', '✨', '🌸', '🌷', '🎀', '🧸', '🍓', '🍒', '🍑', '🌈', '⭐', '💫', '🦋', '🐰', '🐻', '🎈', '🎉', '😂', '🥰', '😎', '🫶', '👑', '💕', '🧋', '🍰', '☁️', '🌙', '🔥', '💯', '🙈']
const FONTS = ['"Noto Serif TC", serif', '-apple-system, "PingFang TC", sans-serif', '"Courier New", monospace', 'cursive', 'Impact, sans-serif']
const RATIOS: [string, number | null][] = [['free', null], ['1:1', 1], ['4:5', 4 / 5], ['3:4', 3 / 4], ['9:16', 9 / 16], ['16:9', 16 / 9]]

/** Convert view-normalised pointer coords → source-space for liquify WarpOps. */
function viewToSrc(x: number, y: number, crop: EditState['crop']): [number, number] {
  let ux = crop.x + x * crop.w
  let uy = crop.y + y * crop.h
  const rot = ((crop.rotate % 4) + 4) % 4
  // Inverse of the approximate overlay mapping
  if (rot === 1) { const t = ux; ux = 1 - uy; uy = t }
  else if (rot === 2) { ux = 1 - ux; uy = 1 - uy }
  else if (rot === 3) { const t = ux; ux = uy; uy = 1 - t }
  if (crop.flipH) ux = 1 - ux
  return [ux, uy]
}

export default function Editor() {
  const t = useT(); const [lang] = useLang(); const nav = useNavigate()
  const ed = useEditor(); const { user } = useUser()
  const [tool, setTool] = useState<Tool>('g_beauty')
  const [sub, setSub] = useState<string>('smooth')
  const [filterCat, setFilterCat] = useState<string>('f_portrait')
  const [toast, setToast] = useState<string | null>(null)
  const [projectId, setProjectId] = useState<string | undefined>()
  const [sel, setSel] = useState<string | null>(null) // selected text/sticker id
  const [cropDraft, setCropDraft] = useState(ed.state.crop)
  const cropStart = useRef(ed.state.crop)
  const [ratio, setRatio] = useState<number | null>(null)
  const [drawColor, setDrawColor] = useState('#f3b3a6'); const [drawW, setDrawW] = useState(24); const [mosaic, setMosaic] = useState(false)
  // slim / heal / hair local UI state
  const [slimSub, setSlimSub] = useState<'face' | 'body' | 'brush'>('face')
  const [liqMode, setLiqMode] = useState<'push' | 'pinch'>('pinch')
  const [liqSize, setLiqSize] = useState(8) // % of min side → 0.02..0.2
  const [liqStrength, setLiqStrength] = useState(55)
  const [healR, setHealR] = useState(2.2) // % of min side
  const [hairCat, setHairCat] = useState<HairCat>('popular')
  const wrap = useRef<HTMLDivElement>(null); const [box, setBox] = useState({ w: 0, h: 0 })
  const originalRef = useRef<Blob | null>(null)
  const savedRef = useRef<string>('')
  const brushCursor = useRef<{ x: number; y: number; visible: boolean }>({ x: 0.5, y: 0.5, visible: false })
  const [, bumpCursor] = useState(0)
  const isDirty = () => JSON.stringify(ed.state) !== savedRef.current
  const say = (m: string) => { setToast(m); setTimeout(() => setToast(null), 1600) }

  // ---- load source ----
  useEffect(() => {
    (async () => {
      const p = takePending()
      let file: Blob | null = p?.file ?? null
      if (p?.project) { file = await loadOriginal(user?.id ?? null, p.project); setProjectId(p.project.id) }
      if (!file) { const fs = await pickFiles(false); file = fs[0] ?? null }
      if (!file) { nav('/'); return }
      originalRef.current = file
      await ed.load(await fileToBitmap(file))
      const st = p?.project?.state as Partial<EditState> | undefined
      if (p?.project?.kind === 'edit' && st && st.adjust) {
        const merged = hydrateState(st)
        ed.commit(merged); savedRef.current = JSON.stringify(merged)
      } else savedRef.current = JSON.stringify(defaultState())
    })()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  // ---- fit canvas to container ----
  useEffect(() => {
    const el = wrap.current; if (!el) return
    const ro = new ResizeObserver(() => setBox({ w: el.clientWidth, h: el.clientHeight })); ro.observe(el); return () => ro.disconnect()
  }, [])
  const fit = (() => { const { w, h } = ed.viewSize; if (!w || !box.w) return { w: 0, h: 0 }; const k = Math.min(box.w / w, box.h / h); return { w: w * k, h: h * k } })()
  useEffect(() => { if (box.w) ed.setMaxSide(Math.round(Math.max(box.w, box.h) * Math.min(2, devicePixelRatio))) }, [box.w, box.h]) // eslint-disable-line react-hooks/exhaustive-deps

  // ---- faces on demand ----
  const needsFace = tool === 'g_beauty' || tool === 'g_reshape' || tool === 'g_makeup' || tool === 'g_slim' || tool === 'g_hair' || (tool === 'g_blur' && ed.state.blur.mode === 'portrait')
  useEffect(() => { if (needsFace && ed.loaded) ed.ensureFaces() }, [needsFace, ed.loaded]) // eslint-disable-line react-hooks/exhaustive-deps

  // ---- crop mode ----
  useEffect(() => {
    ed.setViewFull(tool === 'g_crop')
    if (tool === 'g_crop') { setCropDraft(ed.state.crop); cropStart.current = ed.state.crop }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tool])

  const S = ed.state
  const upd = (patch: Partial<EditState>, commit = false) => (commit ? ed.commit : ed.preview)({ ...S, ...patch })
  const num = <K extends 'adjust' | 'beauty' | 'reshape' | 'makeup'>(group: K, key: keyof EditState[K]) => ({
    value: S[group][key] as number,
    onChange: (v: number) => upd({ [group]: { ...S[group], [key]: v } } as Partial<EditState>),
    onCommit: (v: number) => upd({ [group]: { ...S[group], [key]: v } } as Partial<EditState>, true),
  })

  // ---- pointer handling on canvas ----
  const ptr = useRef<{ id: string | null; sx: number; sy: number; ox: number; oy: number } | null>(null)
  const dragHeals = useRef(S.heals)
  const dragLiquify = useRef(S.liquify)
  const toNorm = (e: RPE) => { const r = (e.currentTarget as HTMLElement).getBoundingClientRect(); return { x: (e.clientX - r.left) / r.width, y: (e.clientY - r.top) / r.height } }
  const onDown = (e: RPE) => {
    const { x, y } = toNorm(e); (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId)
    brushCursor.current = { x, y, visible: (tool === 'g_slim' && slimSub === 'brush') || tool === 'g_heal' }; bumpCursor(n => n + 1)

    if (tool === 'g_heal') {
      const stamp = { x, y, r: healR / 100 }
      dragHeals.current = [...S.heals, stamp]
      ed.preview({ ...S, heals: dragHeals.current })
      ptr.current = { id: 'heal', sx: x, sy: y, ox: 0, oy: 0 }
      return
    }
    if (tool === 'g_slim' && slimSub === 'brush') {
      const [sx, sy] = viewToSrc(x, y, S.crop)
      const stroke: LiquifyStroke = { mode: liqMode, size: liqSize / 100, strength: liqStrength, points: [[sx, sy]] }
      dragLiquify.current = [...S.liquify, stroke]
      ed.preview({ ...S, liquify: dragLiquify.current })
      ptr.current = { id: 'liquify', sx: x, sy: y, ox: 0, oy: 0 }
      return
    }
    if (tool === 'g_draw') { ed.commit({ ...S, strokes: [...S.strokes, { color: drawColor, width: drawW, mosaic, points: [[x, y]] }] }); ptr.current = { id: 'draw', sx: x, sy: y, ox: 0, oy: 0 }; return }
    if (tool === 'g_blur' && (S.blur.mode === 'radial' || S.blur.mode === 'linear')) { upd({ blur: { ...S.blur, cx: x, cy: y } }); ptr.current = { id: 'blur', sx: x, sy: y, ox: 0, oy: 0 }; return }
    if (tool === 'g_text' || tool === 'g_sticker') {
      const items = tool === 'g_text' ? S.texts : S.stickers
      let best: string | null = null, bd = 1e9
      const u = 1 / 1000
      for (const it of items) { const rad = Math.max(0.08, ('size' in it ? it.size : 80) * u * 0.7); const d = Math.hypot((it.x - x) * fit.w / fit.h, it.y - y); if (d < rad && d < bd) { bd = d; best = it.id } }
      const id = best ?? sel; if (!id) return
      setSel(id); const it = items.find(i => i.id === id)!; ptr.current = { id, sx: x, sy: y, ox: it.x, oy: it.y }
    }
  }
  const onMove = (e: RPE) => {
    const { x, y } = toNorm(e)
    if ((tool === 'g_slim' && slimSub === 'brush') || tool === 'g_heal') {
      brushCursor.current = { x, y, visible: true }; bumpCursor(n => n + 1)
    }
    const p = ptr.current; if (!p) return
    if (p.id === 'heal') {
      const last = dragHeals.current[dragHeals.current.length - 1]
      if (!last || Math.hypot(last.x - x, last.y - y) > healR / 100 * 0.55) {
        dragHeals.current = [...dragHeals.current, { x, y, r: healR / 100 }]
        ed.preview({ ...S, heals: dragHeals.current })
      }
      return
    }
    if (p.id === 'liquify') {
      const [sx, sy] = viewToSrc(x, y, S.crop)
      const strokes = dragLiquify.current.slice()
      const cur = strokes[strokes.length - 1]
      strokes[strokes.length - 1] = { ...cur, points: [...cur.points, [sx, sy] as [number, number]] }
      dragLiquify.current = strokes
      ed.preview({ ...S, liquify: strokes })
      return
    }
    if (p.id === 'draw') { const st = [...S.strokes]; const last = { ...st[st.length - 1] }; last.points = [...last.points, [x, y]]; st[st.length - 1] = last; ed.preview({ ...S, strokes: st }); return }
    if (p.id === 'blur') { upd({ blur: { ...S.blur, cx: x, cy: y } }); return }
    const nx = p.ox + (x - p.sx), ny = p.oy + (y - p.sy)
    if (tool === 'g_text') upd({ texts: S.texts.map(i => i.id === p.id ? { ...i, x: nx, y: ny } : i) })
    else upd({ stickers: S.stickers.map(i => i.id === p.id ? { ...i, x: nx, y: ny } : i) })
  }
  const onUp = () => {
    if (ptr.current?.id === 'heal') ed.commit({ ...S, heals: dragHeals.current })
    else if (ptr.current?.id === 'liquify') ed.commit({ ...S, liquify: dragLiquify.current })
    else if (ptr.current && ptr.current.id !== 'draw') ed.commit(S)
    ptr.current = null
  }

  // ---- crop box drag ----
  const cropPtr = useRef<{ mode: string; sx: number; sy: number; c: typeof cropDraft } | null>(null)
  const normInFit = (e: RPE) => { const r = wrap.current!.getBoundingClientRect(); return { x: (e.clientX - r.left - (box.w - fit.w) / 2) / fit.w, y: (e.clientY - r.top - (box.h - fit.h) / 2) / fit.h } }
  const cropDown = (mode: string) => (e: RPE) => { e.stopPropagation(); (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId); const { x, y } = normInFit(e); cropPtr.current = { mode, sx: x, sy: y, c: cropDraft } }
  const cropMove = (e: RPE) => {
    const p = cropPtr.current; if (!p) return
    const { x, y } = normInFit(e); const dx = x - p.sx, dy = y - p.sy
    let { x: cx, y: cy, w, h } = p.c; const asp = fit.w / fit.h
    if (p.mode === 'move') { cx = Math.min(Math.max(0, p.c.x + dx), 1 - w); cy = Math.min(Math.max(0, p.c.y + dy), 1 - h) }
    else {
      const L = p.mode.includes('l'), T = p.mode.includes('t')
      let x1 = L ? p.c.x + dx : p.c.x, x2 = L ? p.c.x + p.c.w : p.c.x + p.c.w + dx
      let y1 = T ? p.c.y + dy : p.c.y, y2 = T ? p.c.y + p.c.h : p.c.y + p.c.h + dy
      x1 = Math.max(0, x1); y1 = Math.max(0, y1); x2 = Math.min(1, x2); y2 = Math.min(1, y2)
      w = Math.max(0.1, x2 - x1); h = Math.max(0.1, y2 - y1)
      if (ratio) { const want = ratio / asp; if (w / h > want) w = h * want; else h = w / want }
      cx = L ? x2 - w : x1; cy = T ? y2 - h : y1
    }
    setCropDraft({ ...p.c, x: cx, y: cy, w, h })
  }
  const applyRatio = (r: number | null) => {
    setRatio(r); if (!r) return
    const asp = fit.w / fit.h; const want = r / asp
    let w = 1, h = 1; if (w / h > want) w = h * want; else h = w / want
    setCropDraft(c => ({ ...c, x: (1 - w) / 2, y: (1 - h) / 2, w, h }))
  }
  const cropCommit = () => { ed.commit({ ...S, crop: cropDraft }); setTool('g_beauty') }

  // ---- save / export ----
  const doSave = async () => {
    const c = ed.exportCanvas(640); if (!c) return
    const p = await saveProject(user?.id ?? null, { id: projectId, kind: 'edit', thumb: thumbOf(c), state: S }, originalRef.current ?? undefined)
    setProjectId(p.id); savedRef.current = JSON.stringify(S); say(t('saved'))
  }
  const doExport = async () => { say(t('exporting')); await new Promise(r => setTimeout(r, 30)); const c = ed.exportCanvas(2400); if (!c) return; const ok = await downloadOrShare(await canvasToBlob(c, 'image/jpeg', 0.9), `meijiao-${Date.now()}.jpg`); setToast(null); if (ok) say(t('exported')) }

  const doAutoHeal = () => {
    const gl = ed.glRef.current; if (!gl || !gl.width) return
    const found = autoDetectBlemishes(gl, gl.width, gl.height, 10)
    if (!found.length) { say(lang === 'zh' ? '沒有偵測到明顯痘斑' : 'No spots found'); return }
    ed.commit({ ...S, heals: [...S.heals, ...found] })
    say(lang === 'zh' ? `已標記 ${found.length} 處` : `Marked ${found.length}`)
  }

  const faceNote = (ed.faceStatus === 'loading' ? t('loadingModel') : ed.faceStatus === 'none' ? t('noFace') : ed.faceStatus === 'error' ? `Beauty engine error: ${ed.faceError}` : ed.faceStatus === 'done' ? `${ed.faces?.length} ${lang === 'zh' ? '張臉' : 'face(s)'}` : null)
  const brushR = tool === 'g_heal' ? healR / 100 : liqSize / 100
  const showBrush = brushCursor.current.visible && (tool === 'g_heal' || (tool === 'g_slim' && slimSub === 'brush'))

  return (
    <div className="h-full flex flex-col bg-ink">
      <div className="safe-top flex items-center px-2 h-14 shrink-0">
        <IconBtn onClick={() => { if (!isDirty() || confirm(t('discard'))) nav('/') }}>‹</IconBtn>
        <div className="flex-1" />
        <IconBtn onClick={ed.undo} disabled={!ed.canUndo} title={t('undo')}>↶</IconBtn>
        <IconBtn onClick={ed.redo} disabled={!ed.canRedo} title={t('redo')}>↷</IconBtn>
        <IconBtn title={t('compare')} className="select-none" onClick={undefined}>
          <span onPointerDown={() => ed.setShowOriginal(true)} onPointerUp={() => ed.setShowOriginal(false)} onPointerLeave={() => ed.setShowOriginal(false)} className="w-10 h-10 grid place-items-center">◧</span>
        </IconBtn>
        <button onClick={doSave} className="h-9 px-3 rounded-full text-sm bg-panel-2 border border-line ml-1">{t('save')}</button>
        <button onClick={doExport} className="h-9 px-3 rounded-full text-sm bg-blush text-ink ml-2 font-medium">{t('export')}</button>
      </div>

      <div ref={wrap} className="flex-1 min-h-0 relative grid place-items-center overflow-hidden">
        <div className="relative touch-none" style={{ width: fit.w, height: fit.h }} onPointerDown={onDown} onPointerMove={onMove} onPointerUp={onUp} onPointerCancel={onUp}>
          <canvas ref={ed.glRef} className="absolute inset-0 w-full h-full" />
          <canvas ref={ed.ovRef} className="absolute inset-0 w-full h-full pointer-events-none" />
          {showBrush && fit.w > 0 && (
            <div className="absolute rounded-full border-2 border-cream/80 pointer-events-none -translate-x-1/2 -translate-y-1/2"
              style={{ left: `${brushCursor.current.x * 100}%`, top: `${brushCursor.current.y * 100}%`, width: brushR * 2 * Math.min(fit.w, fit.h), height: brushR * 2 * Math.min(fit.w, fit.h) }} />
          )}
          {tool === 'g_crop' && fit.w > 0 && (
            <div className="absolute inset-0" onPointerMove={cropMove} onPointerUp={() => cropPtr.current = null}>
              <div className="absolute inset-0 bg-black/60" style={{ clipPath: `polygon(0 0,100% 0,100% 100%,0 100%,0 0,${cropDraft.x * 100}% ${cropDraft.y * 100}%,${cropDraft.x * 100}% ${(cropDraft.y + cropDraft.h) * 100}%,${(cropDraft.x + cropDraft.w) * 100}% ${(cropDraft.y + cropDraft.h) * 100}%,${(cropDraft.x + cropDraft.w) * 100}% ${cropDraft.y * 100}%,${cropDraft.x * 100}% ${cropDraft.y * 100}%)` }} />
              <div className="absolute border-2 border-cream/90" style={{ left: `${cropDraft.x * 100}%`, top: `${cropDraft.y * 100}%`, width: `${cropDraft.w * 100}%`, height: `${cropDraft.h * 100}%` }} onPointerDown={cropDown('move')}>
                <div className="absolute inset-0 grid grid-cols-3 grid-rows-3 pointer-events-none">{Array.from({ length: 9 }).map((_, i) => <div key={i} className="border border-cream/20" />)}</div>
                {['tl', 'tr', 'bl', 'br'].map(h => <div key={h} onPointerDown={cropDown(h)} className={`absolute w-7 h-7 -m-3.5 ${h.includes('t') ? 'top-0' : 'bottom-0'} ${h.includes('l') ? 'left-0' : 'right-0'}`}><div className={`absolute w-4 h-4 border-cream ${h.includes('t') ? 'border-t-4 top-1.5' : 'border-b-4 bottom-1.5'} ${h.includes('l') ? 'border-l-4 left-1.5' : 'border-r-4 right-1.5'}`} /></div>)}
              </div>
            </div>
          )}
          {sel && (tool === 'g_text' || tool === 'g_sticker') && (() => { const it = (tool === 'g_text' ? S.texts : S.stickers).find(i => i.id === sel); return it ? <div className="absolute w-3 h-3 -m-1.5 rounded-full bg-blush border border-ink pointer-events-none" style={{ left: `${it.x * 100}%`, top: `${it.y * 100}%` }} /> : null })()}
        </div>
        {!ed.loaded && <div className="absolute text-fog text-sm">…</div>}
        {needsFace && faceNote && <div className="absolute top-2 left-1/2 -translate-x-1/2 bg-panel/90 text-cream text-xs px-3 py-1.5 rounded-full max-w-[90%] text-center">{faceNote}</div>}
      </div>

      <div className="bg-panel safe-bottom shrink-0">
        {/* ---- sub panel ---- */}
        <div className="min-h-[132px]">
          {tool === 'g_adjust' && <>
            <Slider label={t(sub as TKey)} {...num('adjust', sub as keyof Adjust)} />
            <Row>
              <Swatch icon="✦" label={t('autofix')} onClick={() => ed.commit({ ...S, adjust: { ...S.adjust, contrast: 10, saturation: 8, shadows: 8, highlights: -6, sharpen: 12 } })} />
              {ADJ.map(k => <Swatch key={k} icon={ICON_ADJ[k]} label={t(k)} active={sub === k} dot={S.adjust[k] !== 0} onClick={() => setSub(k)} />)}
            </Row>
          </>}
          {tool === 'g_filter' && <>
            {S.filter.id !== 'none' && <Slider label={t('intensity')} min={0} max={100} value={S.filter.intensity} onChange={v => upd({ filter: { ...S.filter, intensity: v } })} onCommit={v => upd({ filter: { ...S.filter, intensity: v } }, true)} />}
            <Row className="pt-1">
              <Chip active={S.filter.id === 'none'} onClick={() => ed.commit({ ...S, filter: { id: 'none', intensity: 100 } })}>{t('f_none')}</Chip>
              {FILTER_CATS.map(c => <Chip key={c} active={filterCat === c} onClick={() => setFilterCat(c)}>{t(c)}</Chip>)}
            </Row>
            <Row>{FILTERS.filter(f => f.cat === filterCat).map(f => <Swatch key={f.id} icon={<span className="text-[10px] tracking-wide">{f.id.slice(0, 4)}</span>} label={f.name[lang === 'zh' ? 0 : 1]} active={S.filter.id === f.id} onClick={() => ed.commit({ ...S, filter: { id: f.id, intensity: S.filter.intensity } })} />)}</Row>
          </>}
          {tool === 'g_beauty' && <>
            <Slider label={t(sub as TKey)} min={0} {...num('beauty', (BEAUTY.includes(sub as keyof Beauty) ? sub : 'smooth') as keyof Beauty)} />
            <Row>{BEAUTY.map(k => <Swatch key={k} icon={ICON_BEAUTY[k]} label={t(k)} active={sub === k} dot={S.beauty[k] !== 0} onClick={() => setSub(k)} />)}</Row>
          </>}
          {tool === 'g_slim' && <>
            {slimSub === 'face' && <Slider label={t('slimFace')} min={0} max={100} value={S.slim.face} onChange={v => upd({ slim: { ...S.slim, face: v } })} onCommit={v => upd({ slim: { ...S.slim, face: v } }, true)} />}
            {slimSub === 'body' && <Slider label={t('slimBody')} min={0} max={100} value={S.slim.body} onChange={v => upd({ slim: { ...S.slim, body: v } })} onCommit={v => upd({ slim: { ...S.slim, body: v } }, true)} />}
            {slimSub === 'brush' && <>
              <Slider label={t('brushSize')} min={3} max={20} value={liqSize} onChange={setLiqSize} format={v => `${v}`} />
              <Slider label={t('brushStrength')} min={10} max={100} value={liqStrength} onChange={setLiqStrength} />
              <div className="px-5 text-[11px] text-fog pb-1">{t('slimHint')}</div>
            </>}
            <Row>
              <Swatch icon="🫧" label={t('slimFace')} active={slimSub === 'face'} dot={S.slim.face > 0} onClick={() => setSlimSub('face')} />
              <Swatch icon="🧍" label={t('slimBody')} active={slimSub === 'body'} dot={S.slim.body > 0} onClick={() => setSlimSub('body')} />
              <Swatch icon="✍" label={t('liquifyBrush')} active={slimSub === 'brush'} dot={S.liquify.length > 0} onClick={() => setSlimSub('brush')} />
            </Row>
            {slimSub === 'brush' ? (
              <Row>
                <Chip active={liqMode === 'pinch'} onClick={() => setLiqMode('pinch')}>{t('pinchMode')}</Chip>
                <Chip active={liqMode === 'push'} onClick={() => setLiqMode('push')}>{t('pushMode')}</Chip>
                <Chip onClick={() => ed.commit({ ...S, liquify: S.liquify.slice(0, -1) })}>{t('undo')}</Chip>
                <Chip onClick={() => ed.commit({ ...S, liquify: [], slim: { face: 0, body: 0 } })}>{t('reset')}</Chip>
              </Row>
            ) : (
              <Row><Chip onClick={() => ed.commit({ ...S, slim: { face: 0, body: 0 } })}>{t('reset')}</Chip></Row>
            )}
          </>}
          {tool === 'g_heal' && <>
            <Slider label={t('healStrength')} min={1} max={8} step={0.1} value={healR} onChange={setHealR} format={v => v.toFixed(1)} />
            <div className="px-5 text-[11px] text-fog pb-1">{t('healHint')}</div>
            <Row>
              <Swatch icon="🩹" label={t('healTap')} active dot={S.heals.length > 0} onClick={() => {}} />
              <Chip onClick={doAutoHeal}>{t('autoHeal')}</Chip>
              <Chip onClick={() => ed.commit({ ...S, heals: S.heals.slice(0, -1) })}>{t('undo')}</Chip>
              <Chip onClick={() => ed.commit({ ...S, heals: [] })}>{t('reset')}</Chip>
            </Row>
          </>}
          {tool === 'g_hair' && <>
            {S.hair.id !== 'none' && <Slider label={t('hairIntensity')} min={0} max={100} value={S.hair.intensity} onChange={v => upd({ hair: { ...S.hair, intensity: v } })} onCommit={v => upd({ hair: { ...S.hair, intensity: v } }, true)} />}
            {S.hair.id !== 'none' && <ColorRow colors={HAIR_COLORS} value={S.hair.color} onChange={c => upd({ hair: { ...S.hair, color: c } }, true)} />}
            <div className="px-5 text-[11px] text-fog pb-1">{t('hairHint')}</div>
            <Row className="pt-1">
              <Chip active={S.hair.id === 'none'} onClick={() => ed.commit({ ...S, hair: { ...S.hair, id: 'none' } })}>{t('hairNone')}</Chip>
              {HAIR_CATS.map(c => <Chip key={c.id} active={hairCat === c.id} onClick={() => setHairCat(c.id)}>{lang === 'zh' ? c.zh : c.en}</Chip>)}
            </Row>
            <Row>
              {HAIR_STYLES.filter(h => h.cat === hairCat).map(h => (
                <Swatch key={h.id}
                  icon={<span className="w-8 h-8 rounded-full border border-line" style={{ background: `linear-gradient(145deg, ${h.color} 40%, #6b4423)` }} />}
                  label={h.name[lang === 'zh' ? 0 : 1]}
                  active={S.hair.id === h.id}
                  onClick={() => {
                    const preset = findHair(h.id)
                    ed.commit({ ...S, hair: { id: h.id, intensity: S.hair.intensity || 70, color: S.hair.id === 'none' ? (preset?.color ?? h.color) : S.hair.color } })
                  }}
                />
              ))}
            </Row>
          </>}
          {tool === 'g_reshape' && <>
            <Slider label={t(sub as TKey)} {...num('reshape', (RESHAPE.includes(sub as keyof Reshape) ? sub : 'faceSlim') as keyof Reshape)} />
            <Row>{RESHAPE.map(k => <Swatch key={k} icon={ICON_RESHAPE[k]} label={t(k)} active={sub === k} dot={S.reshape[k] !== 0} onClick={() => setSub(k)} />)}</Row>
          </>}
          {tool === 'g_makeup' && (() => { const k = (MAKEUP.includes(sub as keyof Makeup) ? sub : 'lipstick') as keyof Makeup; return <>
            <Slider label={t(k as TKey)} min={0} {...num('makeup', k)} />
            {k === 'lipstick' && <ColorRow colors={LIP_COLORS} value={S.makeup.lipstickColor} onChange={c => upd({ makeup: { ...S.makeup, lipstickColor: c } }, true)} />}
            {k === 'blush' && <ColorRow colors={BLUSH_COLORS} value={S.makeup.blushColor} onChange={c => upd({ makeup: { ...S.makeup, blushColor: c } }, true)} />}
            {k === 'eyeshadow' && <ColorRow colors={SHADOW_COLORS} value={S.makeup.eyeshadowColor} onChange={c => upd({ makeup: { ...S.makeup, eyeshadowColor: c } }, true)} />}
            <Row>{MAKEUP.map(m => <Swatch key={m} icon={ICON_MAKEUP[m]} label={t(m as TKey)} active={k === m} dot={S.makeup[m] !== 0} onClick={() => setSub(m)} />)}</Row>
          </> })()}
          {tool === 'g_crop' && <>
            <Slider label={t('straighten')} min={-30} max={30} value={cropDraft.straighten} onChange={v => { setCropDraft(c => ({ ...c, straighten: v })); ed.preview({ ...S, crop: { ...S.crop, straighten: v } }) }} format={v => `${v}°`} />
            <Row>
              {RATIOS.map(([l, r]) => <Chip key={l} active={ratio === r} onClick={() => applyRatio(r)}>{l === 'free' ? t('free') : l}</Chip>)}
              <Chip onClick={() => { const c = { ...cropDraft, rotate: cropDraft.rotate + 1, x: 0, y: 0, w: 1, h: 1 }; setCropDraft(c); ed.preview({ ...S, crop: c }) }}>⟳ {t('rotate')}</Chip>
              <Chip onClick={() => { const c = { ...cropDraft, flipH: !cropDraft.flipH }; setCropDraft(c); ed.preview({ ...S, crop: c }) }}>⇄ {t('flipH')}</Chip>
              <Chip onClick={() => { setCropDraft(defaultState().crop); ed.preview({ ...S, crop: defaultState().crop }) }}>{t('reset')}</Chip>
            </Row>
            <div className="flex justify-between px-4 pb-2"><button className="text-fog" onClick={() => { ed.preview({ ...S, crop: cropStart.current }); setTool('g_beauty') }}>{t('cancel')}</button><button className="text-blush font-medium" onClick={cropCommit}>{t('done')}</button></div>
          </>}
          {tool === 'g_blur' && <>
            {S.blur.mode !== 'none' && <Slider label={t('intensity')} min={0} max={100} value={S.blur.amount} onChange={v => upd({ blur: { ...S.blur, amount: v } })} onCommit={v => upd({ blur: { ...S.blur, amount: v } }, true)} />}
            {(S.blur.mode === 'radial' || S.blur.mode === 'linear') && <Slider label={t('size')} min={5} max={80} value={Math.round(S.blur.size * 100)} onChange={v => upd({ blur: { ...S.blur, size: v / 100 } })} onCommit={v => upd({ blur: { ...S.blur, size: v / 100 } }, true)} />}
            {S.blur.mode === 'linear' && <Slider label={t('rotate')} min={0} max={180} value={Math.round(S.blur.angle * 180 / Math.PI)} onChange={v => upd({ blur: { ...S.blur, angle: v * Math.PI / 180 } })} onCommit={v => upd({ blur: { ...S.blur, angle: v * Math.PI / 180 } }, true)} />}
            <Row>{(['none', 'radial', 'linear', 'portrait'] as const).map(m => <Swatch key={m} icon={{ none: '○', radial: '◎', linear: '☰', portrait: '👤' }[m]} label={m === 'none' ? t('reset') : t(m)} active={S.blur.mode === m} onClick={() => ed.commit({ ...S, blur: { ...S.blur, mode: m } })} />)}</Row>
          </>}
          {tool === 'g_text' && (() => { const it = S.texts.find(i => i.id === sel); return <>
            {it ? <>
              <Slider label={t('size')} min={20} max={300} value={it.size} onChange={v => upd({ texts: S.texts.map(i => i.id === sel ? { ...i, size: v } : i) })} onCommit={v => upd({ texts: S.texts.map(i => i.id === sel ? { ...i, size: v } : i) }, true)} />
              <ColorRow value={it.color} onChange={c => upd({ texts: S.texts.map(i => i.id === sel ? { ...i, color: c } : i) }, true)} />
              <Row>
                {FONTS.map((f, i) => <Chip key={i} active={it.font === f} onClick={() => upd({ texts: S.texts.map(x => x.id === sel ? { ...x, font: f } : x) }, true)}><span style={{ fontFamily: f }}>Aa 字</span></Chip>)}
                <Chip active={it.outline !== 'none'} onClick={() => upd({ texts: S.texts.map(x => x.id === sel ? { ...x, outline: x.outline === 'none' ? (x.color === '#000000' ? '#ffffff' : '#000000') : 'none' } : x) }, true)}>{t('outline')}</Chip>
                <Chip onClick={() => upd({ texts: S.texts.map(x => x.id === sel ? { ...x, rotate: (x.rotate + 15) % 360 } : x) }, true)}>⟳ 15°</Chip>
                <Chip onClick={() => { const v = prompt(t('typeHere'), it.text); if (v !== null) upd({ texts: S.texts.map(x => x.id === sel ? { ...x, text: v } : x) }, true) }}>✎</Chip>
                <Chip onClick={() => { upd({ texts: S.texts.filter(x => x.id !== sel) }, true); setSel(null) }}>🗑 {t('delete')}</Chip>
              </Row>
            </> : <div className="px-5 py-3 text-fog text-sm">{t('addText')} ↓</div>}
            <Row>
              <Chip onClick={() => { const v = prompt(t('typeHere')); if (!v) return; const id = crypto.randomUUID(); ed.commit({ ...S, texts: [...S.texts, { id, text: v, x: 0.5, y: 0.5, size: 80, color: '#ffffff', outline: 'none', font: FONTS[0], rotate: 0 }] }); setSel(id) }}>＋ {t('addText')}</Chip>
              {S.texts.map(x => <Chip key={x.id} active={sel === x.id} onClick={() => setSel(x.id)}>{x.text.slice(0, 8)}</Chip>)}
            </Row>
          </> })()}
          {tool === 'g_sticker' && (() => { const it = S.stickers.find(i => i.id === sel); return <>
            {it ? <>
              <Slider label={t('size')} min={30} max={400} value={it.size} onChange={v => upd({ stickers: S.stickers.map(i => i.id === sel ? { ...i, size: v } : i) })} onCommit={v => upd({ stickers: S.stickers.map(i => i.id === sel ? { ...i, size: v } : i) }, true)} />
              <Row><Chip onClick={() => upd({ stickers: S.stickers.map(x => x.id === sel ? { ...x, rotate: (x.rotate + 15) % 360 } : x) }, true)}>⟳ 15°</Chip><Chip onClick={() => { upd({ stickers: S.stickers.filter(x => x.id !== sel) }, true); setSel(null) }}>🗑 {t('delete')}</Chip></Row>
            </> : <div className="px-5 py-3 text-fog text-sm">{t('g_sticker')} ↓</div>}
            <Row>{EMOJI.map(e => <button key={e} className="shrink-0 w-11 h-11 text-2xl rounded-xl bg-panel-2" onClick={() => { const id = crypto.randomUUID(); ed.commit({ ...S, stickers: [...S.stickers, { id, emoji: e, x: 0.5, y: 0.5, size: 140, rotate: 0 }] }); setSel(id) }}>{e}</button>)}</Row>
          </> })()}
          {tool === 'g_draw' && <>
            <Slider label={t('size')} min={4} max={120} value={drawW} onChange={setDrawW} />
            <ColorRow value={drawColor} onChange={setDrawColor} />
            <Row><Chip active={mosaic} onClick={() => setMosaic(m => !m)}>▦ {t('mosaic')}</Chip><Chip onClick={() => ed.commit({ ...S, strokes: S.strokes.slice(0, -1) })}>{t('undo')}</Chip><Chip onClick={() => ed.commit({ ...S, strokes: [] })}>{t('reset')}</Chip></Row>
          </>}
          {tool === 'g_frame' && <>
            {S.frame.id !== 'none' && <Slider label={t('size')} min={1} max={12} value={S.frame.size} onChange={v => upd({ frame: { ...S.frame, size: v } })} onCommit={v => upd({ frame: { ...S.frame, size: v } }, true)} />}
            <Row>{(['none', 'white', 'black', 'polaroid', 'film', 'rounded'] as const).map(f => <Swatch key={f} icon={{ none: '○', white: '▢', black: '◼', polaroid: '🖼', film: '🎞', rounded: '▢' }[f]} label={t(('fr_' + f) as TKey)} active={S.frame.id === f} onClick={() => ed.commit({ ...S, frame: { ...S.frame, id: f } })} />)}</Row>
          </>}
        </div>
        {/* ---- tool tabs (the palette) ---- */}
        <div className="flex gap-0 overflow-x-auto no-scrollbar px-2 py-2 border-t border-line">
          {TOOLS.map(tl => <button key={tl.id} onClick={() => { setTool(tl.id); setSel(null); setSub(tl.id === 'g_adjust' ? 'brightness' : tl.id === 'g_beauty' ? 'smooth' : tl.id === 'g_reshape' ? 'faceSlim' : tl.id === 'g_makeup' ? 'lipstick' : sub); brushCursor.current.visible = false }}
            className={`shrink-0 flex flex-col items-center gap-1 w-[64px] py-1 ${tool === tl.id ? 'text-blush' : 'text-fog'}`}>
            <span className="text-xl leading-none">{tl.icon}</span><span className="text-[11px]">{t(tl.id)}</span>
          </button>)}
        </div>
      </div>
      <Toast msg={toast} />
    </div>
  )
}

const ICON_ADJ: Record<keyof Adjust, string> = { brightness: '☀', contrast: '◑', saturation: '🎨', warmth: '🌡', tint: '🟣', highlights: '▲', shadows: '▼', sharpen: '◇', vignette: '◌', grain: '∷', fade: '≈' }
const ICON_BEAUTY: Record<keyof Beauty, string> = { smooth: '🧴', brighten: '🤍', evenTone: '🪞', eyeBright: '👁', teeth: '🦷', darkCircle: '🌙' }
const ICON_RESHAPE: Record<keyof Reshape, string> = { faceSlim: '🫧', jaw: '◡', chin: '▽', forehead: '△', noseSlim: '👃', noseLen: '↕', eyeSize: '👀', eyeDist: '↔', mouth: '👄', lips: '💋' }
const ICON_MAKEUP: Record<keyof Makeup, string> = { lipstick: '💄', blush: '🌸', eyeshadow: '🎨', eyeliner: '✒', brows: '〰', contour: '◐', lipstickColor: '', blushColor: '', eyeshadowColor: '' } as Record<keyof Makeup, string>
