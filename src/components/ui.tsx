import { type ReactNode, useRef } from 'react'

export function Slider({ label, value, min = -100, max = 100, step = 1, onChange, onCommit, format }: {
  label: string; value: number; min?: number; max?: number; step?: number
  onChange: (v: number) => void; onCommit?: (v: number) => void; format?: (v: number) => string
}) {
  const startRef = useRef<number | null>(null)
  return (
    <div className="px-5 py-1">
      <div className="flex justify-between text-xs mb-0.5">
        <span className="text-fog">{label}</span>
        <span className="text-cream tabular-nums">{format ? format(value) : value}</span>
      </div>
      <input type="range" className="fill" min={min} max={max} step={step} value={value}
        onPointerDown={() => { startRef.current = value }}
        onChange={e => onChange(Number(e.target.value))}
        onPointerUp={e => { const v = Number((e.target as HTMLInputElement).value); if (startRef.current !== v) onCommit?.(v); startRef.current = null }}
        onKeyUp={e => onCommit?.(Number((e.target as HTMLInputElement).value))}
      />
    </div>
  )
}

export function Swatch({ icon, label, active, onClick, dot }: { icon: ReactNode; label: string; active?: boolean; onClick: () => void; dot?: boolean }) {
  return (
    <button className={`swatch ${active ? 'active' : ''}`} onClick={onClick}>
      <span className="swatch-dot relative">{icon}{dot && <span className="absolute -top-0.5 -right-0.5 w-2.5 h-2.5 rounded-full bg-blush" />}</span>
      <span className="swatch-label truncate max-w-full">{label}</span>
    </button>
  )
}

export function Row({ children, className = '' }: { children: ReactNode; className?: string }) {
  return <div className={`flex gap-1 overflow-x-auto no-scrollbar px-3 py-2 ${className}`}>{children}</div>
}

export function Chip({ children, active, onClick }: { children: ReactNode; active?: boolean; onClick: () => void }) {
  return <button onClick={onClick} className={`shrink-0 px-3 h-8 rounded-full text-sm border ${active ? 'bg-blush text-ink border-blush' : 'bg-panel-2 border-line text-cream'}`}>{children}</button>
}

export function IconBtn({ children, onClick, disabled, title, className = '' }: { children: ReactNode; onClick?: () => void; disabled?: boolean; title?: string; className?: string }) {
  return <button title={title} disabled={disabled} onClick={onClick} className={`w-10 h-10 grid place-items-center rounded-full text-lg disabled:opacity-30 active:bg-panel-2 ${className}`}>{children}</button>
}

export function Toast({ msg }: { msg: string | null }) {
  if (!msg) return null
  return <div className="fixed left-1/2 -translate-x-1/2 bottom-28 bg-cream text-ink px-4 py-2 rounded-full text-sm shadow-lg z-50">{msg}</div>
}

export const COLORS = ['#ffffff', '#000000', '#f3b3a6', '#e28a78', '#c8425a', '#f5d77a', '#8fd3c2', '#7fb3ff', '#b58cff', '#ff7ab8']
export function ColorRow({ value, onChange, colors = COLORS }: { value: string; onChange: (c: string) => void; colors?: string[] }) {
  return (
    <Row>
      {colors.map(c => <button key={c} onClick={() => onChange(c)} style={{ background: c }} className={`shrink-0 w-8 h-8 rounded-full border-2 ${value === c ? 'border-cream' : 'border-line'}`} />)}
      <label className="shrink-0 w-8 h-8 rounded-full border-2 border-line grid place-items-center text-xs bg-[conic-gradient(red,yellow,lime,cyan,blue,magenta,red)]">
        <input type="color" className="opacity-0 w-0 h-0" value={value} onChange={e => onChange(e.target.value)} />
      </label>
    </Row>
  )
}
