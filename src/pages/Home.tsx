import { useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { useT, useLang } from '../lib/i18n'
import { useUser } from '../lib/supabase'
import { listProjects, deleteProject, type Project } from '../lib/store'
import { pickFiles } from '../lib/image'
import { setPending } from '../lib/pending'

export default function Home() {
  const t = useT(); const [lang, setLang] = useLang(); const nav = useNavigate(); const { user, ready } = useUser()
  const [projects, setProjects] = useState<Project[]>([])
  const refresh = () => listProjects(user?.id ?? null).then(setProjects)
  useEffect(() => { if (ready) refresh() }, [ready, user?.id]) // eslint-disable-line react-hooks/exhaustive-deps

  const openEdit = async () => { const f = await pickFiles(false); if (!f[0]) return; setPending({ file: f[0] }); nav('/edit') }
  const openCollage = async () => { const f = await pickFiles(true); if (f.length < 2) return; setPending({ files: f }); nav('/collage') }
  const openProject = (p: Project) => { setPending({ project: p }); nav(p.kind === 'collage' ? '/edit' : '/edit') }

  return (
    <div className="h-full overflow-y-auto safe-top safe-bottom">
      <header className="flex items-center justify-between px-5 pt-4 pb-2">
        <div className="flex items-center gap-3">
          <img src={import.meta.env.BASE_URL + 'icon-192.png'} alt="" className="w-11 h-11 rounded-xl" />
          <div>
          <h1 className="font-display text-3xl leading-none tracking-wide">{lang === 'zh' ? '美蕉' : 'Meijiao'}</h1>
          <p className="text-fog text-xs mt-1">{t('tagline')}</p>
          </div>
        </div>
        <div className="flex items-center gap-2">
          <button onClick={() => setLang(lang === 'zh' ? 'en' : 'zh')} className="h-8 px-2.5 rounded-full border border-line text-xs text-fog">{lang === 'zh' ? 'EN' : '中'}</button>
          <button onClick={() => nav('/account')} className="w-8 h-8 rounded-full bg-panel-2 border border-line grid place-items-center text-sm">{user ? (user.email?.[0]?.toUpperCase() ?? '•') : '○'}</button>
        </div>
      </header>

      <div className="grid grid-cols-2 gap-3 px-5 mt-4">
        <button onClick={openEdit} className="col-span-2 h-36 rounded-3xl bg-blush text-ink flex flex-col items-start justify-end p-5 active:scale-[.98] transition">
          <span className="text-4xl">✨</span><span className="text-xl font-medium mt-1">{t('edit')}</span><span className="text-xs opacity-70">{t('pickPhoto')}</span>
        </button>
        <button onClick={openCollage} className="h-28 rounded-3xl bg-panel border border-line flex flex-col items-start justify-end p-4 active:scale-[.98] transition">
          <span className="text-2xl">⊞</span><span className="font-medium mt-1">{t('collage')}</span><span className="text-[11px] text-fog">{t('pickPhotos')}</span>
        </button>
        <button onClick={() => nav('/camera')} className="h-28 rounded-3xl bg-panel border border-line flex flex-col items-start justify-end p-4 active:scale-[.98] transition">
          <span className="text-2xl">📷</span><span className="font-medium mt-1">{t('camera')}</span><span className="text-[11px] text-fog">{t('liveBeauty')}</span>
        </button>
      </div>

      <section className="px-5 mt-8">
        <h2 className="text-fog text-xs tracking-widest uppercase mb-3">{t('recent')}</h2>
        {projects.length === 0 ? <p className="text-fog text-sm">{t('empty')}</p> : (
          <div className="grid grid-cols-3 gap-2">
            {projects.map(p => (
              <div key={p.id} className="relative aspect-square rounded-xl overflow-hidden bg-panel">
                <img src={p.thumb} alt="" className="w-full h-full object-cover" onClick={() => openProject(p)} />
                <button onClick={async () => { if (confirm(t('deleteConfirm'))) { await deleteProject(user?.id ?? null, p.id); refresh() } }} className="absolute top-1 right-1 w-6 h-6 rounded-full bg-ink/70 text-xs grid place-items-center">×</button>
              </div>
            ))}
          </div>
        )}
      </section>
      <p className="text-center text-[10px] text-fog/60 mt-10 mb-4">build {__BUILD__}</p>
    </div>
  )
}
