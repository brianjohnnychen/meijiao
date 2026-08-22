import { useEffect, useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { Renderer } from '../engine/gl'
import { defaultState, type EditState, type Face } from '../engine/types'
import { loadFaceLandmarker } from '../engine/face'
import { buildMasks, reshapeOps } from '../engine/facegeom'
import { FILTERS } from '../engine/filters'
import { Slider, Row, Chip, IconBtn } from '../components/ui'
import { useT, useLang } from '../lib/i18n'
import { setPending } from '../lib/pending'
import { canvasToBlob } from '../lib/image'

export default function Camera() {
  const t = useT(); const [lang] = useLang(); const nav = useNavigate()
  const video = useRef<HTMLVideoElement>(null); const canvas = useRef<HTMLCanvasElement>(null)
  const [facing, setFacing] = useState<'user' | 'environment'>('user')
  const [state, setState] = useState<EditState>(() => ({ ...defaultState(), beauty: { ...defaultState().beauty, smooth: 40, brighten: 15 } }))
  const [err, setErr] = useState<string | null>(null)
  const sRef = useRef(state); sRef.current = state
  const facesRef = useRef<Face[]>([])

  useEffect(() => {
    let stop = false; let raf = 0; let stream: MediaStream | null = null; let r: Renderer | null = null
    let fl: Awaited<ReturnType<typeof loadFaceLandmarker>> | null = null; let frame = 0
    ;(async () => {
      try {
        stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: facing, width: { ideal: 1280 }, height: { ideal: 720 } }, audio: false })
        const v = video.current!; v.srcObject = stream; await v.play()
        r = new Renderer(canvas.current!)
        loadFaceLandmarker().then(async l => { await l.setOptions({ runningMode: 'VIDEO' }); if (!stop) fl = l }).catch(() => {})
        const loop = () => {
          if (stop || !r) return
          const v = video.current!
          if (v.videoWidth) {
            r.setSource(v)
            if (fl && frame++ % 3 === 0) {
              const res = fl.detectForVideo(v, performance.now())
              const fs = (res.faceLandmarks ?? []).map(f => f.map(p => ({ x: p.x, y: p.y, z: p.z })))
              facesRef.current = fs
              r.setMasks(fs.length ? buildMasks(fs, 512, Math.round(512 * v.videoHeight / v.videoWidth), sRef.current.makeup) : null)
            }
            const s = sRef.current; const asp = v.videoWidth / v.videoHeight
            const sz = Math.min(1280, v.videoWidth)
            r.render(s, reshapeOps(facesRef.current, s.reshape, asp), sz, Math.round(sz / asp))
          }
          raf = requestAnimationFrame(loop)
        }
        loop()
      } catch (e) { setErr(String(e)) }
    })()
    return () => { stop = true; cancelAnimationFrame(raf); stream?.getTracks().forEach(tr => tr.stop()); r?.dispose() }
  }, [facing])

  const snap = async () => {
    const c = canvas.current!; const out = document.createElement('canvas'); out.width = c.width; out.height = c.height
    const x = out.getContext('2d')!
    if (facing === 'user') { x.translate(out.width, 0); x.scale(-1, 1) }
    x.drawImage(c, 0, 0)
    const b = await canvasToBlob(out); setPending({ file: new File([b], 'camera.jpg', { type: 'image/jpeg' }) }); nav('/edit')
  }
  const B = state.beauty
  return (
    <div className="h-full flex flex-col bg-ink">
      <div className="safe-top flex items-center px-2 h-14 shrink-0"><IconBtn onClick={() => nav('/')}>‹</IconBtn><div className="flex-1" /><IconBtn onClick={() => setFacing(f => f === 'user' ? 'environment' : 'user')}>🔄</IconBtn></div>
      <div className="flex-1 min-h-0 grid place-items-center overflow-hidden">
        <video ref={video} playsInline muted className="hidden" />
        <canvas ref={canvas} className="max-w-full max-h-full" style={{ transform: facing === 'user' ? 'scaleX(-1)' : undefined }} />
        {err && <p className="absolute text-sm text-fog px-6 text-center">{err}</p>}
      </div>
      <div className="bg-panel safe-bottom shrink-0">
        <Slider label={t('smooth')} min={0} value={B.smooth} onChange={v => setState(s => ({ ...s, beauty: { ...s.beauty, smooth: v } }))} />
        <Slider label={t('faceSlim')} value={state.reshape.faceSlim} onChange={v => setState(s => ({ ...s, reshape: { ...s.reshape, faceSlim: v } }))} />
        <Row>
          <Chip active={state.filter.id === 'none'} onClick={() => setState(s => ({ ...s, filter: { id: 'none', intensity: 100 } }))}>{t('f_none')}</Chip>
          {FILTERS.filter(f => f.cat === 'f_portrait' || f.cat === 'f_ccd').map(f => <Chip key={f.id} active={state.filter.id === f.id} onClick={() => setState(s => ({ ...s, filter: { id: f.id, intensity: 100 } }))}>{f.name[lang === 'zh' ? 0 : 1]}</Chip>)}
        </Row>
        <div className="grid place-items-center py-3"><button onClick={snap} className="w-[72px] h-[72px] rounded-full border-4 border-cream bg-blush active:scale-95 transition" /></div>
      </div>
    </div>
  )
}
