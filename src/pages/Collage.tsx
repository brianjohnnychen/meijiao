import { useEffect, useMemo, useRef, useState, type PointerEvent as RPE } from 'react'
import { useNavigate } from 'react-router-dom'
import { TEMPLATES, ASPECTS, BGS, templatesFor, type Template, type Cell } from '../engine/collage'
import { Slider, Row, Chip, IconBtn, Toast } from '../components/ui'
import { useT } from '../lib/i18n'
import { fileToBitmap, thumbOf, canvasToBlob, downloadOrShare, pickFiles } from '../lib/image'
import { takePending, setPending } from '../lib/pending'
import { saveProject } from '../lib/store'
import { useUser } from '../lib/supabase'

interface Photo { bmp: ImageBitmap; url: string; scale: number; tx: number; ty: number } // tx/ty: fraction of cell
interface FreeCell extends Cell { idx: number }
interface Gesture { cell: number; d0: number; a0: number; s0: number; w0: number; h0: number; rot0: number; tx0: number; ty0: number; cx0: number; cy0: number; fx0: number; fy0: number; moved: boolean; two: boolean }

export default function Collage() {
  const t = useT(); const nav = useNavigate(); const { user } = useUser()
  const [photos, setPhotos] = useState<Photo[]>([])
  const [order, setOrder] = useState<number[]>([])
  const [tpl, setTpl] = useState<Template>(TEMPLATES[0])
  const [aspect, setAspect] = useState(1)
  const [border, setBorder] = useState(3); const [gap, setGap] = useState(2); const [radius, setRadius] = useState(0)
  const [bg, setBg] = useState(BGS[0])
  const [sel, setSel] = useState<number | null>(null)
  const [swapMode, setSwapMode] = useState(false)
  const [target, setTarget] = useState<'frame' | 'photo'>('frame') // freeform: what drag/pinch acts on
  const savedRef = useRef(false)
  const [free, setFree] = useState<FreeCell[]>([])
  const [badge, setBadge] = useState<string | null>(null)
  const [toast, setToast] = useState<string | null>(null)
  const wrap = useRef<HTMLDivElement>(null); const [box, setBox] = useState({ w: 0, h: 0 })
  const say = (m: string) => { setToast(m); setTimeout(() => setToast(null), 1600) }

  useEffect(() => {
    (async () => {
      const p = takePending(); let files = p?.files ?? []
      if (files.length < 2) files = await pickFiles(true)
      if (files.length < 2) { nav('/'); return }
      files = files.slice(0, 9)
      const ps: Photo[] = []
      for (const f of files) { const bmp = await fileToBitmap(f, 1600); ps.push({ bmp, url: URL.createObjectURL(f), scale: 1, tx: 0, ty: 0 }) }
      setPhotos(ps); setOrder(ps.map((_, i) => i))
      setTpl(templatesFor(ps.length)[0])
      setFree(ps.map((ph, i) => { const a = ph.bmp.width / ph.bmp.height; const w = 0.42; return { idx: i, x: 0.06 + (i % 3) * 0.28, y: 0.06 + Math.floor(i / 3) * 0.28, w, h: w / a, rot: (i % 2 ? 7 : -6) } }))
    })()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])
  useEffect(() => { const el = wrap.current; if (!el) return; const ro = new ResizeObserver(() => setBox({ w: el.clientWidth, h: el.clientHeight })); ro.observe(el); return () => ro.disconnect() }, [])
  const fit = useMemo(() => { if (!box.w) return { w: 0, h: 0 }; const k = Math.min(box.w, box.h * aspect); return { w: k, h: k / aspect } }, [box, aspect])

  const cells: Cell[] = tpl.free ? free : tpl.cells
  const cellRect = (c: Cell) => {
    const b = border / 100, g = gap / 100
    return { x: b + c.x * (1 - 2 * b) + g / 2, y: b + c.y * (1 - 2 * b) + g / 2, w: c.w * (1 - 2 * b) - g, h: c.h * (1 - 2 * b) - g, rot: c.rot ?? 0 }
  }
  /** Pixel geometry of a photo inside a cell of cw×ch px (cover + zoom + pan). Shared by preview and export. */
  const imgGeom = (ph: Photo, cw: number, ch: number) => {
    const k = Math.max(cw / ph.bmp.width, ch / ph.bmp.height) * ph.scale
    const w = ph.bmp.width * k, h = ph.bmp.height * k
    return { w, h, left: cw / 2 - w / 2 + ph.tx * cw, top: ch / 2 - h / 2 + ph.ty * ch }
  }

  // ---- gestures: tap = select · drag = pan (grid) / move (free) · pinch = zoom · twist = rotate (free) ----
  const ptrs = useRef(new Map<number, { x: number; y: number }>())
  const g = useRef<Gesture | null>(null)
  const norm = (e: RPE) => { const r = wrap.current!.getBoundingClientRect(); return { x: (e.clientX - r.left - (box.w - fit.w) / 2) / fit.w, y: (e.clientY - r.top - (box.h - fit.h) / 2) / fit.h } }
  const two = () => { const [a, b] = [...ptrs.current.values()]; return { d: Math.hypot((a.x - b.x) * fit.w, (a.y - b.y) * fit.h), a: Math.atan2((b.y - a.y) * fit.h, (b.x - a.x) * fit.w) * 180 / Math.PI } }
  const onDown = (i: number) => (e: RPE) => {
    e.stopPropagation(); (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId)
    const p = norm(e); ptrs.current.set(e.pointerId, p)
    const ph = photos[order[i]]; const fc = free[i]
    if (ptrs.current.size === 1) g.current = { cell: i, d0: 0, a0: 0, s0: ph.scale, w0: fc?.w ?? 0, h0: fc?.h ?? 0, rot0: fc?.rot ?? 0, tx0: ph.tx, ty0: ph.ty, cx0: p.x, cy0: p.y, fx0: fc?.x ?? 0, fy0: fc?.y ?? 0, moved: false, two: false }
    else if (g.current) { const { d, a } = two(); g.current.d0 = d; g.current.a0 = a; g.current.s0 = ph.scale; g.current.w0 = fc?.w ?? 0; g.current.h0 = fc?.h ?? 0; g.current.rot0 = fc?.rot ?? 0; g.current.two = true; g.current.moved = true }
  }
  const onMove = (e: RPE) => {
    const G = g.current; if (!G || !ptrs.current.has(e.pointerId)) return
    ptrs.current.set(e.pointerId, norm(e))
    const i = G.cell; const rect = cellRect(cells[i])
    if (ptrs.current.size >= 2 && G.d0 > 0) {
      const { d, a } = two(); const s = d / G.d0
      if (tpl.free && target === 'frame') {
        const rot = Math.round(G.rot0 + (a - G.a0))
        setFree(fs => fs.map((c, k) => k === i ? { ...c, w: Math.min(1.5, Math.max(0.12, G.w0 * s)), h: Math.min(1.5, Math.max(0.12, G.h0 * s)), rot } : c))
        setBadge(`${((rot % 360) + 360) % 360}°`)
      } else setPhotos(ps => ps.map((p, k) => k === order[i] ? { ...p, scale: Math.min(6, Math.max(1, G.s0 * s)) } : p))
      return
    }
    if (G.two) return // lifted one finger: ignore until both are up
    const p = ptrs.current.get(e.pointerId)!; const dx = p.x - G.cx0, dy = p.y - G.cy0
    if (Math.hypot(dx * fit.w, dy * fit.h) > 6) G.moved = true
    if (!G.moved) return
    if (tpl.free && target === 'frame') { setFree(fs => fs.map((c, k) => k === i ? { ...c, x: G.fx0 + dx, y: G.fy0 + dy } : c)); return }
    setPhotos(ps => ps.map((ph, k) => k === order[i] ? { ...ph, tx: G.tx0 + dx / rect.w, ty: G.ty0 + dy / rect.h } : ph))
  }
  const onUp = (e: RPE) => {
    const G = g.current; ptrs.current.delete(e.pointerId)
    if (ptrs.current.size > 0 || !G) return
    setBadge(null)
    if (!G.moved) {
      if (swapMode && sel !== null && sel !== G.cell) { setOrder(o => { const n = [...o]; [n[sel], n[G.cell]] = [n[G.cell], n[sel]]; return n }); setSwapMode(false) }
      else { setSel(G.cell); setSwapMode(false) }
    }
    g.current = null
  }

  // ---- render (export) ----
  const render = (W: number) => {
    const H = Math.round(W / aspect); const c = document.createElement('canvas'); c.width = W; c.height = H; const x = c.getContext('2d')!
    if (bg === 'blur' && photos[0]) { x.filter = `blur(${W * 0.04}px)`; const ph = photos[0].bmp; const k = Math.max(W / ph.width, H / ph.height) * 1.2; x.drawImage(ph, (W - ph.width * k) / 2, (H - ph.height * k) / 2, ph.width * k, ph.height * k); x.filter = 'none' }
    else if (bg.startsWith('linear')) { const m = bg.match(/#[0-9a-f]{6}/gi) ?? ['#fff', '#fff']; const gr = x.createLinearGradient(0, 0, W, H); gr.addColorStop(0, m[0]); gr.addColorStop(1, m[1]); x.fillStyle = gr; x.fillRect(0, 0, W, H) }
    else { x.fillStyle = bg; x.fillRect(0, 0, W, H) }
    cells.forEach((cell, i) => {
      const ph = photos[order[i]]; if (!ph) return
      const r = cellRect(cell); const cw = r.w * W, ch = r.h * H
      x.save(); x.translate((r.x + r.w / 2) * W, (r.y + r.h / 2) * H); x.rotate(r.rot * Math.PI / 180)
      if (tpl.free || cell.rot) { x.shadowColor = 'rgba(0,0,0,.3)'; x.shadowBlur = W * 0.015; x.shadowOffsetY = W * 0.004; x.fillStyle = '#fff'; x.fillRect(-cw / 2, -ch / 2, cw, ch); x.shadowColor = 'transparent' }
      x.beginPath(); x.roundRect(-cw / 2, -ch / 2, cw, ch, radius / 100 * Math.min(cw, ch)); x.clip()
      const gm = imgGeom(ph, cw, ch)
      x.drawImage(ph.bmp, -cw / 2 + gm.left, -ch / 2 + gm.top, gm.w, gm.h)
      x.restore()
    })
    return c
  }
  const doExport = async () => { say(t('exporting')); await new Promise(r => setTimeout(r, 30)); const c = render(2400); const ok = await downloadOrShare(await canvasToBlob(c, 'image/jpeg', 0.9), `meijiao-collage-${Date.now()}.jpg`); setToast(null); if (ok) say(t('exported')) }
  const doEdit = async () => { const c = render(2400); const b = await canvasToBlob(c); setPending({ file: new File([b], 'collage.jpg', { type: 'image/jpeg' }) }); nav('/edit') }
  const doSave = async () => { const c = render(800); await saveProject(user?.id ?? null, { kind: 'collage', thumb: thumbOf(c), state: { tpl: tpl.id, aspect, border, gap, radius, bg } }, await canvasToBlob(render(2400))); savedRef.current = true; say(t('saved')) }

  const tpls = templatesFor(photos.length)
  const bgCss = bg === 'blur' ? '#ddd' : bg
  const selCell = sel !== null ? cells[sel] : null

  return (
    <div className="h-full flex flex-col bg-ink">
      <div className="safe-top flex items-center px-2 h-14 shrink-0">
        <IconBtn onClick={() => { if (!photos.length || savedRef.current || confirm(t('discardCollage'))) nav('/') }}>‹</IconBtn>
        <span className="text-xs text-fog ml-1 truncate">{swapMode ? t('swapTarget') : tpl.free ? (target === 'frame' ? t('freeHint') : t('gridHint')) : t('gridHint')}</span>
        <div className="flex-1" />
        <button onClick={doSave} className="h-9 px-3 rounded-full text-sm bg-panel-2 border border-line">{t('save')}</button>
        <button onClick={doEdit} className="h-9 px-3 rounded-full text-sm bg-panel-2 border border-line ml-2">{t('edit')} ›</button>
        <button onClick={doExport} className="h-9 px-3 rounded-full text-sm bg-blush text-ink ml-2 font-medium">{t('export')}</button>
      </div>
      <div ref={wrap} className="flex-1 min-h-0 grid place-items-center overflow-hidden p-2 relative" onPointerDown={() => { setSel(null); setSwapMode(false) }}>
        <div className="relative overflow-hidden touch-none" style={{ width: fit.w, height: fit.h, background: bgCss }} onPointerMove={onMove} onPointerUp={onUp} onPointerCancel={onUp}>
          {bg === 'blur' && photos[0] && <img src={photos[0].url} className="absolute inset-0 w-full h-full object-cover blur-xl scale-125" alt="" />}
          {cells.map((cell, i) => {
            const ph = photos[order[i]]; if (!ph) return null
            const r = cellRect(cell); const cw = r.w * fit.w, ch = r.h * fit.h; const gm = imgGeom(ph, cw, ch)
            const paper = tpl.free || !!cell.rot
            return <div key={i} onPointerDown={onDown(i)} className={`absolute overflow-hidden ${sel === i ? 'outline outline-3 outline-blush z-10' : ''}`}
              style={{ left: r.x * fit.w, top: r.y * fit.h, width: cw, height: ch, borderRadius: `${radius}%`, transform: `rotate(${r.rot}deg)`, background: paper ? '#fff' : undefined, boxShadow: paper ? '0 4px 14px rgba(0,0,0,.3)' : undefined }}>
              <img src={ph.url} draggable={false} alt="" className="absolute max-w-none pointer-events-none" style={{ left: gm.left, top: gm.top, width: gm.w, height: gm.h }} />
            </div>
          })}
          {/* ghost: full photo of the selected cell, outside its frame */}
          {selCell && photos[order[sel!]] && (() => { const r = cellRect(selCell); const ph = photos[order[sel!]]; const cw = r.w * fit.w, ch = r.h * fit.h; const gm = imgGeom(ph, cw, ch); return (
            <div className="absolute pointer-events-none z-20" style={{ left: r.x * fit.w, top: r.y * fit.h, width: cw, height: ch, transform: `rotate(${r.rot}deg)` }}>
              <img src={ph.url} alt="" className="absolute max-w-none opacity-30" style={{ left: gm.left, top: gm.top, width: gm.w, height: gm.h, filter: 'grayscale(.7)' }} />
              <div className="absolute inset-0 outline outline-3 outline-blush" style={{ borderRadius: `${radius}%` }} />
            </div>) })()}
          {badge && <div className="absolute top-2 left-1/2 -translate-x-1/2 z-30 bg-ink/80 text-cream text-sm px-3 py-1 rounded-full tabular-nums">{badge}</div>}
        </div>
        {sel !== null && (
          <div className="absolute bottom-3 left-1/2 -translate-x-1/2 z-30 flex gap-1 bg-panel/95 border border-line rounded-full px-2 py-1" onPointerDown={e => e.stopPropagation()}>
            {tpl.free && <span className="flex rounded-full overflow-hidden border border-line"><button onClick={() => setTarget('frame')} className={`px-3 h-8 text-sm ${target === 'frame' ? 'bg-blush text-ink' : 'text-cream'}`}>{t('frameMode')}</button><button onClick={() => setTarget('photo')} className={`px-3 h-8 text-sm ${target === 'photo' ? 'bg-blush text-ink' : 'text-cream'}`}>{t('photoMode')}</button></span>}
            <Chip active={swapMode} onClick={() => setSwapMode(m => !m)}>⇄ {t('swap')}</Chip>
            {tpl.free && <Chip onClick={() => setFree(fs => fs.map((c, k) => k === sel ? { ...c, rot: ((c.rot ?? 0) + 90) % 360 } : c))}>⟳ 90°</Chip>}
            {tpl.free && <Chip onClick={() => setFree(fs => fs.map((c, k) => k === sel ? { ...c, rot: 0 } : c))}>0°</Chip>}
            <Chip onClick={() => setPhotos(ps => ps.map((p, k) => k === order[sel] ? { ...p, scale: 1, tx: 0, ty: 0 } : p))}>{t('reset')}</Chip>
            <Chip onClick={() => { setSel(null); setSwapMode(false) }}>{t('done')}</Chip>
          </div>
        )}
      </div>
      <div className="bg-panel safe-bottom shrink-0">
        <Row>{tpls.map(tp => <button key={tp.id} onClick={() => { setTpl(tp); setSel(null) }} className={`shrink-0 w-12 h-12 rounded-lg border relative ${tpl.id === tp.id ? 'border-blush' : 'border-line'}`}>
          {tp.free ? <span className="text-[10px] text-fog">{t('freeform')}</span> : tp.cells.map((c, k) => <span key={k} className="absolute bg-fog/70 rounded-[1px]" style={{ left: `${c.x * 100 + 4}%`, top: `${c.y * 100 + 4}%`, width: `${c.w * 100 - 8}%`, height: `${c.h * 100 - 8}%`, transform: `rotate(${c.rot ?? 0}deg)` }} />)}
        </button>)}</Row>
        <Row>
          {ASPECTS.map(([l, a]) => <Chip key={l} active={aspect === a} onClick={() => setAspect(a)}>{l}</Chip>)}
          <span className="w-px bg-line mx-1 shrink-0" />
          {BGS.map(b => <button key={b} onClick={() => setBg(b)} className={`shrink-0 w-8 h-8 rounded-full border-2 grid place-items-center text-[9px] ${bg === b ? 'border-cream' : 'border-line'}`} style={{ background: b === 'blur' ? '#555' : b }}>{b === 'blur' ? '◌' : ''}</button>)}
        </Row>
        <div className="grid grid-cols-3">
          <Slider label={t('border')} min={0} max={12} value={border} onChange={setBorder} />
          <Slider label={t('gap')} min={0} max={10} value={gap} onChange={setGap} />
          <Slider label={t('radius')} min={0} max={50} value={radius} onChange={setRadius} />
        </div>
      </div>
      <Toast msg={toast} />
    </div>
  )
}
