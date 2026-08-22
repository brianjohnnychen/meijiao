// Projects: guest → IndexedDB; signed in → Supabase (table `projects`, bucket `photos`).
import { get, set, del, keys } from 'idb-keyval'
import { supabase } from './supabase'

export interface Project {
  id: string
  kind: 'edit' | 'collage'
  thumb: string            // data URL (small jpeg)
  created_at: string
  updated_at: string
  state: unknown           // edit stack / collage state (serialisable)
  originalBlob?: Blob      // guest only
  original_url?: string    // cloud only
}

const uid = () => crypto.randomUUID()

export async function listProjects(userId: string | null): Promise<Project[]> {
  if (userId && supabase) {
    const { data } = await supabase.from('projects').select('id,kind,thumb,created_at,updated_at,state,original_url').eq('user_id', userId).order('updated_at', { ascending: false }).limit(100)
    return (data ?? []) as Project[]
  }
  const ks = (await keys()).filter(k => String(k).startsWith('proj:'))
  const ps = (await Promise.all(ks.map(k => get<Project>(k)))).filter(Boolean) as Project[]
  return ps.sort((a, b) => b.updated_at.localeCompare(a.updated_at))
}

export async function saveProject(userId: string | null, p: Omit<Project, 'id' | 'created_at' | 'updated_at'> & { id?: string }, original?: Blob): Promise<Project> {
  const now = new Date().toISOString()
  const id = p.id ?? uid()
  if (userId && supabase) {
    let original_url = p.original_url
    if (original && !original_url) {
      const path = `${userId}/${id}.jpg`
      await supabase.storage.from('photos').upload(path, original, { upsert: true, contentType: original.type || 'image/jpeg' })
      original_url = path
    }
    const row = { id, user_id: userId, kind: p.kind, thumb: p.thumb, state: p.state, original_url, updated_at: now }
    await supabase.from('projects').upsert(row)
    return { ...row, created_at: now } as Project
  }
  const prev = await get<Project>(`proj:${id}`)
  const proj: Project = { id, kind: p.kind, thumb: p.thumb, state: p.state, created_at: prev?.created_at ?? now, updated_at: now, originalBlob: original ?? prev?.originalBlob }
  await set(`proj:${id}`, proj)
  return proj
}

export async function deleteProject(userId: string | null, id: string) {
  if (userId && supabase) {
    await supabase.from('projects').delete().eq('id', id)
    await supabase.storage.from('photos').remove([`${userId}/${id}.jpg`])
    return
  }
  await del(`proj:${id}`)
}

export async function loadOriginal(userId: string | null, p: Project): Promise<Blob | null> {
  if (p.originalBlob) return p.originalBlob
  if (userId && supabase && p.original_url) {
    const { data } = await supabase.storage.from('photos').download(p.original_url)
    return data ?? null
  }
  return null
}

/** On first sign-in, push guest projects to the cloud. */
export async function migrateGuestProjects(userId: string) {
  if (!supabase) return
  const ks = (await keys()).filter(k => String(k).startsWith('proj:'))
  for (const k of ks) {
    const p = await get<Project>(k)
    if (!p) continue
    await saveProject(userId, { id: p.id, kind: p.kind, thumb: p.thumb, state: p.state }, p.originalBlob)
    await del(k)
  }
}
