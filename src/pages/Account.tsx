import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { useT, useLang } from '../lib/i18n'
import { supabase, useUser } from '../lib/supabase'
import { migrateGuestProjects } from '../lib/store'
import { IconBtn } from '../components/ui'

export default function Account() {
  const t = useT(); const [lang, setLang] = useLang(); const nav = useNavigate(); const { user } = useUser()
  const [email, setEmail] = useState(''); const [pw, setPw] = useState(''); const [msg, setMsg] = useState<string | null>(null); const [busy, setBusy] = useState(false)
  const run = async (fn: () => Promise<{ error: { message: string } | null }>) => {
    if (!supabase) return; const sb = supabase; setBusy(true); setMsg(null)
    const { error } = await fn(); setBusy(false)
    if (error) { setMsg(error.message); return }
    const { data } = await sb.auth.getUser()
    if (data.user) { await migrateGuestProjects(data.user.id); nav('/') }
  }
  const magic = async () => { if (!supabase) return; setBusy(true); const { error } = await supabase.auth.signInWithOtp({ email, options: { emailRedirectTo: location.origin + location.pathname } }); setBusy(false); setMsg(error ? error.message : t('linkSent')) }
  const google = () => supabase?.auth.signInWithOAuth({ provider: 'google', options: { redirectTo: location.origin + location.pathname } })

  return (
    <div className="h-full safe-top safe-bottom px-5">
      <div className="flex items-center h-14 -ml-3"><IconBtn onClick={() => nav('/')}>‹</IconBtn><span className="font-medium">{t('settings')}</span><div className="flex-1" /><img src={import.meta.env.BASE_URL + 'icon-192.png'} alt="" className="w-8 h-8 rounded-lg" /></div>
      <div className="flex items-center justify-between py-3 border-b border-line">
        <span>{t('language')}</span>
        <div className="flex gap-1">{(['zh', 'en'] as const).map(l => <button key={l} onClick={() => setLang(l)} className={`h-8 px-3 rounded-full text-sm border ${lang === l ? 'bg-blush text-ink border-blush' : 'border-line'}`}>{l === 'zh' ? '繁中' : 'EN'}</button>)}</div>
      </div>
      <div className="py-5">
        {!supabase ? <p className="text-fog text-sm">{t('cloudOff')}</p>
        : user ? <>
          <p className="text-sm mb-3">{user.email}</p>
          <button onClick={() => supabase!.auth.signOut().then(() => nav('/'))} className="h-10 px-4 rounded-full border border-line text-sm">{t('signOut')}</button>
        </> : <>
          <p className="text-fog text-sm mb-4">{t('signInHint')}</p>
          <input className="w-full h-11 px-4 rounded-xl bg-panel border border-line mb-2" placeholder={t('email')} type="email" inputMode="email" autoCapitalize="none" value={email} onChange={e => setEmail(e.target.value)} />
          <input className="w-full h-11 px-4 rounded-xl bg-panel border border-line mb-3" placeholder={t('password')} type="password" value={pw} onChange={e => setPw(e.target.value)} />
          <div className="flex gap-2 flex-wrap">
            <button disabled={busy} onClick={() => run(() => supabase!.auth.signInWithPassword({ email, password: pw }))} className="h-10 px-4 rounded-full bg-blush text-ink text-sm font-medium disabled:opacity-50">{t('signIn')}</button>
            <button disabled={busy} onClick={() => run(() => supabase!.auth.signUp({ email, password: pw }))} className="h-10 px-4 rounded-full border border-line text-sm disabled:opacity-50">{t('signUp')}</button>
            <button disabled={busy || !email} onClick={magic} className="h-10 px-4 rounded-full border border-line text-sm disabled:opacity-50">{t('sendLink')}</button>
          </div>
          <button onClick={google} className="mt-3 h-10 px-4 rounded-full border border-line text-sm w-full">Google</button>
          {msg && <p className="text-sm mt-3 text-jade">{msg}</p>}
        </>}
      </div>
    </div>
  )
}
