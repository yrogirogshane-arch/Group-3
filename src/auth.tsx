import { createContext, useContext, useEffect, useState, ReactNode } from 'react'
import { supabase } from './lib/supabase'
import type { Profile } from './types'

type AuthState = { profile: Profile | null; loading: boolean; missing: boolean; loadError: string }
const Ctx = createContext<AuthState>({ profile: null, loading: true, missing: false, loadError: '' })
export const useAuth = () => useContext(Ctx)

<<<<<<< HEAD

=======
// The Login page sets signingUp = true while registering, so a new account is not auto-logged-in.
>>>>>>> d14dc3a1411ecd8e43a0854c9c4ffeeafec701ba
export const authGate = { signingUp: false }

export function AuthProvider({ children }: { children: ReactNode }) {
  const [profile, setProfile] = useState<Profile | null>(null)
  const [loading, setLoading] = useState(true)
  const [missing, setMissing] = useState(false)
  const [loadError, setLoadError] = useState('')

  const load = async (uid?: string) => {
    if (!uid || authGate.signingUp) { setProfile(null); setMissing(false); setLoadError(''); setLoading(false); return }
    const { data, error } = await supabase.from('profiles').select('*').eq('id', uid).maybeSingle()
    if (error) console.error('Profile load error:', error.message)
    setLoadError(error ? error.message : '')
    setProfile(data ?? null)
    setMissing(!data)
    setLoading(false)
  }

  useEffect(() => {
    supabase.auth.getSession().then(({ data }) => load(data.session?.user.id))
    const { data: sub } = supabase.auth.onAuthStateChange((_e, s) => { setTimeout(() => load(s?.user.id), 0) })
    return () => sub.subscription.unsubscribe()
  }, [])

<<<<<<< HEAD
 
=======
  // While a student is waiting for approval, check again every 4 seconds.
  // When the admin approves, the student side opens by itself.
>>>>>>> d14dc3a1411ecd8e43a0854c9c4ffeeafec701ba
  const waiting = !!profile && profile.role === 'student' && !profile.approved
  useEffect(() => {
    if (!waiting || !profile) return
    const id = profile.id
    const timer = setInterval(() => load(id), 4000)
    return () => clearInterval(timer)
  }, [waiting, profile?.id])

  return <Ctx.Provider value={{ profile, loading, missing, loadError }}>{children}</Ctx.Provider>
}