import { createContext, ReactNode, useContext, useEffect, useRef, useState } from 'react'
import { supabase } from './lib/supabase'
import { useAuth } from './auth'

export type Note = { id: number; title: string; body: string | null; link: string | null; read: boolean; created_at: string }
type Toast = { id: number; title: string; body: string }
type Ctx = {
  notes: Note[]; unread: number; pendingStudents: number; toasts: Toast[]
  unreadFor: (link: string) => number
  markRead: (link?: string) => void
  dismiss: (id: number) => void
}

const NotifyCtx = createContext<Ctx>({ notes: [], unread: 0, pendingStudents: 0, toasts: [], unreadFor: () => 0, markRead: () => {}, dismiss: () => {} })
export const useNotify = () => useContext(NotifyCtx)

// Vibrates on Android Chrome (needs one tap on the page first). Laptops and iPhones cannot vibrate.
const buzz = () => { try { navigator.vibrate?.([250, 120, 250]) } catch { /* not supported */ } }
const beep = () => {
  try {
    const A = window.AudioContext || (window as any).webkitAudioContext
    const ctx = new A(); const o = ctx.createOscillator(); const g = ctx.createGain()
    o.connect(g); g.connect(ctx.destination); o.frequency.value = 880; g.gain.value = 0.08
    o.start(); o.stop(ctx.currentTime + 0.18); setTimeout(() => ctx.close(), 400)
  } catch { /* ignore */ }
}

export function NotifyProvider({ children }: { children: ReactNode }) {
  const { profile } = useAuth()
  const uid = profile?.id
  const staff = !!profile && profile.role !== 'student'
  const [notes, setNotes] = useState<Note[]>([])
  const [toasts, setToasts] = useState<Toast[]>([])
  const [pendingStudents, setPendingStudents] = useState(0)
  const seen = useRef<Set<number> | null>(null)
  const prevPending = useRef<number | null>(null)

  const alertUser = (title: string, body: string) => {
    const id = Date.now() + Math.random()
    setToasts(t => [...t.slice(-2), { id, title, body }])
    buzz(); beep()
    setTimeout(() => setToasts(t => t.filter(x => x.id !== id)), 7000)
  }

  const loadNotes = async () => {
    if (!uid) return
    const { data } = await supabase.from('notifications').select('id,title,body,link,read,created_at')
      .eq('user_id', uid).order('created_at', { ascending: false }).limit(30)
    const list = (data ?? []) as Note[]
    if (seen.current === null) seen.current = new Set(list.map(n => n.id))
    else for (const n of list) {
      if (!seen.current.has(n.id)) { seen.current.add(n.id); if (!n.read) alertUser(n.title, n.body ?? '') }
    }
    setNotes(list)
  }

  const loadPending = async () => {
    if (!staff) return
    const { count } = await supabase.from('profiles').select('id', { count: 'exact', head: true }).eq('role', 'student').eq('approved', false)
    const n = count ?? 0
    if (prevPending.current !== null && n > prevPending.current) alertUser('New student registered', 'A student is waiting for your approval.')
    prevPending.current = n
    setPendingStudents(n)
  }

  useEffect(() => {
    if (!uid) return
    seen.current = null; prevPending.current = null
    loadNotes(); loadPending()
    let ch = supabase.channel('notify-' + Math.random().toString(36).slice(2))
      .on('postgres_changes', { event: '*', schema: 'public', table: 'notifications' }, () => { loadNotes() })
<<<<<<< HEAD
    if (staff) ch = ch.on('postgres_changes', { event: '*', schema: 'public', table: 'profiles' }, () => { setTimeout(loadPending, 500) })
    ch.subscribe()
    const timer = setInterval(() => { loadNotes(); loadPending() }, 3000)
=======
    if (staff) ch = ch.on('postgres_changes', { event: '*', schema: 'public', table: 'profiles' }, () => { setTimeout(loadPending, 2500) })
    ch.subscribe()
    const timer = setInterval(() => { loadNotes(); loadPending() }, 8000)
>>>>>>> d14dc3a1411ecd8e43a0854c9c4ffeeafec701ba
    return () => { supabase.removeChannel(ch); clearInterval(timer) }
  }, [uid, staff])

  const unread = notes.filter(n => !n.read).length
  const unreadFor = (link: string) => notes.filter(n => !n.read && n.link === link).length
  const markRead = async (link?: string) => {
    const ids = notes.filter(n => !n.read && (!link || n.link === link)).map(n => n.id)
    if (!ids.length) return
    setNotes(ns => ns.map(n => ids.includes(n.id) ? { ...n, read: true } : n))
    await supabase.from('notifications').update({ read: true }).in('id', ids)
  }
  const dismiss = (id: number) => setToasts(t => t.filter(x => x.id !== id))

  return (
    <NotifyCtx.Provider value={{ notes, unread, unreadFor, pendingStudents, markRead, toasts, dismiss }}>
      {children}
      <div className="fixed top-3 right-3 z-50 space-y-2 w-72 max-w-[calc(100vw-1.5rem)]">
        {toasts.map(t => (
          <button key={t.id} onClick={() => dismiss(t.id)} className="block w-full text-left bg-white border-l-4 border-amber-400 rounded-lg shadow-2xl p-3">
            <p className="font-semibold text-teal-900 text-sm">🔔 {t.title}</p>
            {t.body && <p className="text-xs text-stone-600 mt-0.5">{t.body}</p>}
          </button>))}
      </div>
    </NotifyCtx.Provider>
  )
}