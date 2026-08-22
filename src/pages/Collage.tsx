import { useEffect, useMemo, useRef, useState, type PointerEvent as RPE } from 'react'
import { useNavigate } from 'react-router-dom'
import { TEMPLATES, ASPECTS, BGS, templatesFor, type Template, type Cell } from '../engine/collage'
import { Slider, Row, Chip, IconBtn, Toast } from '../components/ui'
import { useT } from '../lib/i18n'
import { fileToBitmap, thumbOf, canvasToBlob, downloadOrShare, pickFiles } from '../lib/image'
import { takePending, setPending } from '../lib/pending'
import { saveProject } from '../lib/store'
import { useUser } from '../lib/supabase'

interface Photo { bmp: ImageBitmap; url: string; scale: number; tx: number; ty: number } // tx/ty in fraction of cell
interface FreeCell extends Cell { idx: number }

export default function Collage() {
  const t = useT(); const nav = useNavigate(); const { user } = useUser()
  const [photos, setPhotos] = useState<Photo[]>([])
  const [order, setOrder] = useState<number[]>([])     // cell i → photo index
  const [tpl, setTpl] = useState<Template>(TEMPLATES[0])
  const [aspect, setAspect] = useState(1)
  const [border, setBorder] = useState(3); const [gap, setGap] = useState(2); const [radius, setRadius] = useState(0)
  const [bg, setBg] = useState(BGS[0])
  const [sel, setSel] = useState<number | null>(null)
  const [free, setFree] = useState<FreeCell[]>([])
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
      const tt = templatesFor(ps.length); setTpl(tt[0])
      setFree(ps.map((ph, i) => { const a = ph.bmp.width / ph.bmp.height; const w = 0.45; return { idx: i, x: 0.05 + (i % 3) * 0.3, y: 0.05 + Math.floor(i / 3) * 0.3, w, h: w / a, rot: (i % 2 ? 6 : -6) } }))
    })()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])
  useEffect(() => { const el = wrap.current; if (!el) return; const ro = new ResizeObserver(() => setBox({ w: el.clientWidth, h: el.clientHeight })); ro.observe(el); return () => ro.disconnect() }, [])
  const fit = useMemo(() => { if (!box.w) return { w: 0, h: 0 }; const k = Math.min(box.w / 1, box.h / (1 / aspect)); return { w: k, h: k / aspect } }, [box, aspect])

  const cells: Cell[] = tpl.free ? free : tpl.cells
  const cellRect = (c: Cell) => {
    const b = border / 100, g = gap / 100
    return { x: b + c.x * (1 - 2 * b) + g / 2, y: b + c.y * (1 - 2 * b) + g / 2, w: c.w * (1 - 2 * b) - g, h: c.h * (1 - 2 * b) - g, rot: c.rot ?? 0 }
  }

  // ---- gestures: tap = select/swap; drag = pan; pinch = zoom; in free mode drag moves the cell ----
  const ptrs = useRef(new Map<number, { x: number; y: number }>())
  const gest = useRef<{ cell: number; d0: number; s0: number; tx0: number; ty0: number; cx0: number; cy0: number; moved: boolean; fx0: number; fy0: number } | null>(null)
  const norm = (e: RPE) => { const r = wrap.current!.getBoundingClientRect(); return { x: (e.clientX - r.left - (box.w - fit.w) / 2) / fit.w, y: (e.clientY - r.top - (box.h - fit.h) / 2) / fit.h } }
  const onDown = (i: number) => (e: RPE) => {
    e.stopPropagation(); (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId)
    const p = norm(e); ptrs.current.set(e.pointerId, p)
    const ph = photos[order[i]]; const fc = free[i]
    if (ptrs.current.size === 1) gest.current = { cell: i, d0: 0, s0: ph.scale, tx0: ph.tx, ty0: ph.ty, cx0: p.x, cy0: p.y, moved: false, fx0: fc?.x ?? 0, fy0: fc?.y ?? 0 }
    else if (gest.current) { const [a, b] = [...ptrs.current.values()]; gest.current.d0 = Math.hypot(a.x - b.x, a.y - b.y); gest.current.s0 = ph.scale }
  }
  const onMove = (e: RPE) => {
    const g = gest.current; if (!g || !ptrs.current.has(e.pointerId)) return
    ptrs.current.set(e.pointerId, norm(e))
    const i = g.cell; const rect = cellRect(cells[i])
    if (ptrs.current.size >= 2) {
      const [a, b] = [...ptrs.current.values()]; const d = Math.hypot(a.x - b.x, a.y - b.y)
      if (g.d0 > 0) { const s = Math.min(6, Math.max(1, g.s0 * d / g.d0)); setPhotos(ps => ps.map((p, k) => k === order[i] ? { ...p, scale: s } : p)) }
      g.moved = true; return
    }
    const p = ptrs.current.get(e.pointerId)!; const dx = p.x - g.cx0, dy = p.y - g.cy0
    if (Math.hypot(dx, dy) > 0.01) g.moved = true
    if (tpl.free) { setFree(fs => fs.map((c, k) => k === i ? { ...c, x: g.fx0 + dx, y: g.fy0 + dy } : c)); return }
    setPhotos(ps => ps.map((ph, k) => k === order[i] ? { ...ph, tx: g.tx0 + dx / rect.w, ty: g.ty0 + dy / rect.h } : ph))
  }
  const onUp = (e: RPE) => {
    const g = gest.current; ptrs.current.delete(e.pointerId)
    if (ptrs.current.size > 0 || !g) return
    if (!g.moved) {
      if (sel !== null && sel !== g.cell) { setOrder(o => { const n = [...o]; [n[sel], n[g.cell]] = [n[g.cell], n[sel]]; return n }); setSel(null) }
      else setSel(sel === g.cell ? null : g.cell)
    }
    gest.current = null
  }

  // ---- render to canvas ----
  const render = (W: number) => {
    const H = Math.round(W / aspect); const c = document.createElement('canvas'); c.width = W; c.height = H; const x = c.getContext('2d')!
    if (bg === 'blur' && photos[0]) { x.filter = `blur(${W * 0.04}px)`; const ph = photos[0].bmp; const k = Math.max(W / ph.width, H / ph.height) * 1.2; x.drawImage(ph, (W - ph.width * k) / 2, (H - ph.height * k) / 2, ph.width * k, ph.height * k); x.filter = 'none' }
    else if (bg.startsWith('linear')) { const m = bg.match(/#[0-9a-f]{6}/gi) ?? ['#fff', '#fff']; const gr = x.createLinearGradient(0, 0, W, H); gr.addColorStop(0, m[0]); gr.addColorStop(1, m[1]); x.fillStyle = gr; x.fillRect(0, 0, W, H) }
    else { x.fillStyle = bg; x.fillRect(0, 0, W, H) }
    cells.forEach((cell, i) => {
      const ph = photos[order[i]]; if (!ph) return
      const r = cellRect(cell); const cx = (r.x + r.w / 2) * W, cy = (r.y + r.h / 2) * H, cw = r.w * W, ch = r.h * H
      x.save(); x.translate(cx, cy); x.rotate(r.rot * Math.PI / 180)
      const rr = radius / 100 * Math.min(cw, ch)
      x.beginPath(); x.roundRect(-cw / 2, -ch / 2, cw, ch, rr); x.clip()
      if (tpl.free || cell.rot) { x.fillStyle = '#fff'; x.fillRect(-cw / 2, -ch / 2, cw, ch) }
      const k = Math.max(cw / ph.bmp.width, ch / ph.bmp.height) * ph.scale
      x.drawImage(ph.bmp, -ph.bmp.width * k / 2 + ph.tx * cw, -ph.bmp.height * k / 2 + ph.ty * ch, ph.bmp.width * k, ph.bmp.height * k)
      x.restore()
    })
    return c
  }
  const doExport = async () => { const c = render(2400); await downloadOrShare(await canvasToBlob(c, 'image/jpeg', 0.9), `meijiao-collage-${Date.now()}.jpg`) }
  const doEdit = async () => { const c = render(2400); const b = await canvasToBlob(c); setPending({ file: new File([b], 'collage.jpg', { type: 'image/jpeg' }) }); nav('/edit') }
  const doSave = async () => { const c = render(800); await saveProject(user?.id ?? null, { kind: 'collage', thumb: thumbOf(c), state: { tpl: tpl.id, aspect, border, gap, radius, bg } }, await canvasToBlob(render(2400))); say(t('saved')) }

  const tpls = templatesFor(photos.length)
  const bgCss = bg === 'blur' ? '#ddd' : bg

  return (
    <div className="h-full flex flex-col bg-ink">
      <div className="safe-top flex items-center px-2 h-14 shrink-0">
        <IconBtn onClick={() => nav('/')}>‹</IconBtn>
        <span className="text-xs text-fog ml-1">{t('swapHint')}</span>
        <div className="flex-1" />
        <button onClick={doSave} className="h-9 px-3 rounded-full text-sm bg-panel-2 border border-line">{t('save')}</button>
        <button onClick={doEdit} className="h-9 px-3 rounded-full text-sm bg-panel-2 border border-line ml-2">{t('edit')} ›</button>
        <button onClick={doExport} className="h-9 px-3 rounded-full text-sm bg-blush text-ink ml-2 font-medium">{t('export')}</button>
      </div>
      <div ref={wrap} className="flex-1 min-h-0 grid place-items-center overflow-hidden p-2">
        <div className="relative overflow-hidden touch-none" style={{ width: fit.w, height: fit.h, background: bgCss }} onPointerMove={onMove} onPointerUp={onUp} onPointerCancel={onUp}>
          {bg === 'blur' && photos[0] && <img src={photos[0].url} className="absolute inset-0 w-full h-full object-cover blur-xl scale-125" alt="" />}
          {sel !== null && photos[order[sel]] && cells[sel] && (() => { const r = cellRect(cells[sel]); const ph = photos[order[sel]]; return (
            <div className="absolute pointer-events-none" style={{ left: `${r.x * 100}%`, top: `${r.y * 100}%`, width: `${r.w * 100}%`, height: `${r.h * 100}%`, transform: `rotate(${r.rot}deg)`, overflow: 'visible', zIndex: 5 }}>
              <img src={ph.url} alt="" className="absolute inset-0 w-full h-full object-cover opacity-35" style={{ transform: `translate(${ph.tx * 100}%, ${ph.ty * 100}%) scale(${ph.scale})`, filter: 'grayscale(0.6)' }} />
            </div>) })()}
          {cells.map((cell, i) => {
            const ph = photos[order[i]]; if (!ph) return null
            const r = cellRect(cell)
            return <div key={i} onPointerDown={onDown(i)} className={`absolute overflow-hidden ${sel === i ? 'outline outline-3 outline-blush z-10' : ''}`}
              style={{ left: `${r.x * 100}%`, top: `${r.y * 100}%`, width: `${r.w * 100}%`, height: `${r.h * 100}%`, borderRadius: `${radius}%`, transform: `rotate(${r.rot}deg)`, background: (tpl.free || cell.rot) ? '#fff' : undefined, boxShadow: (tpl.free || cell.rot) ? '0 4px 14px rgba(0,0,0,.3)' : undefined }}>
              <img src={ph.url} draggable={false} alt="" className="absolute inset-0 w-full h-full object-cover pointer-events-none" style={{ transform: `translate(${ph.tx * 100}%, ${ph.ty * 100}%) scale(${ph.scale})` }} />
            </div>
          })}
        </div>
      </div>
      <div className="bg-panel safe-bottom shrink-0">
        <Row>{tpls.map(tp => <button key={tp.id} onClick={() => setTpl(tp)} className={`shrink-0 w-12 h-12 rounded-lg border relative ${tpl.id === tp.id ? 'border-blush' : 'border-line'}`}>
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
