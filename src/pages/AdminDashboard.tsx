import { useEffect, useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { supabase } from '../lib/supabase'
import { useAuth } from '../auth'
import { useLive } from '../live'
import { useNotify } from '../notify'
<<<<<<< HEAD
import { isLate } from '../types'
import { inScope } from '../monitor'

type Item = { id: number; status: string; programs?: string | null }
type Req = { id: number; status: string; due_date: string; due_at: string | null; equipment?: { programs?: string | null } | null }
=======
import { fmtDue, isLate } from '../types'

type Item = { id: number; status: string }
type Req = { id: number; status: string; due_date: string; due_at: string | null
  equipment?: { name: string; code: string } | null; profiles?: { full_name: string; program?: string | null } | null }
>>>>>>> d14dc3a1411ecd8e43a0854c9c4ffeeafec701ba

export default function AdminDashboard() {
  const { profile } = useAuth()
  const { pendingStudents } = useNotify()
<<<<<<< HEAD
  const myProg = profile?.program ?? ''
=======
>>>>>>> d14dc3a1411ecd8e43a0854c9c4ffeeafec701ba
  const [items, setItems] = useState<Item[]>([])
  const [reqs, setReqs] = useState<Req[]>([])
  const [loading, setLoading] = useState(true)
  const [err, setErr] = useState('')
  const [tick, setTick] = useState(0)

  const load = async () => {
    const [eq, rq] = await Promise.all([
<<<<<<< HEAD
      supabase.from('equipment').select('id,status,programs').range(0, 1999),
      supabase.from('borrow_requests').select('id,status,due_date,due_at,equipment(programs)'),
=======
      supabase.from('equipment').select('id,status').range(0, 1999),
      supabase.from('borrow_requests').select('*, equipment(name,code), profiles(full_name,program)').order('date_requested', { ascending: false }),
>>>>>>> d14dc3a1411ecd8e43a0854c9c4ffeeafec701ba
    ])
    if (eq.error) setErr(eq.error.message); else { setErr(''); setItems((eq.data ?? []) as Item[]) }
    if (!rq.error) setReqs((rq.data ?? []) as unknown as Req[])
    setLoading(false)
  }
  useLive(load, ['equipment', 'borrow_requests'], [], 5000)
  useEffect(() => { const t = setInterval(() => setTick(n => n + 1), 20000); return () => clearInterval(t) }, [])

<<<<<<< HEAD
  const stats = useMemo(() => {
    const mine = items.filter(i => inScope(i.programs, myProg))
    const myReqs = reqs.filter(r => inScope(r.equipment?.programs, myProg))
    return {
      total: mine.length,
      available: mine.filter(i => i.status === 'available').length,
      borrowed: mine.filter(i => i.status === 'borrowed').length,
      unavailable: mine.filter(i => i.status === 'maintenance' || i.status === 'missing').length,
      pending: myReqs.filter(r => r.status === 'pending').length,
      overdue: myReqs.filter(r => isLate(r.status, r.due_at, r.due_date)).length,
    }
  }, [items, reqs, myProg, tick])

  const card = (label: string, value: number, color: string, to: string) => (
    <Link to={to} className={`flex flex-col justify-center rounded-2xl p-5 text-white shadow hover:shadow-xl hover:-translate-y-0.5 transition ${color}`}>
      <p className="text-5xl sm:text-6xl font-extrabold">{value}</p>
      <p className="text-base sm:text-lg opacity-90 mt-1">{label} →</p>
    </Link>)

  if (loading) return <p className="p-4">Loading dashboard…</p>
  return (
    <div className="flex flex-col gap-4 min-h-[calc(100dvh-11rem)]">
      <div className="flex items-start gap-3">
        <div className="mr-auto">
          <h1 className="text-2xl font-extrabold text-teal-900">Admin dashboard{myProg ? ` · ${myProg}` : ''}</h1>
          <p className="text-stone-600">Welcome, {profile?.full_name}. Monitoring your program's equipment and items for all students.</p>
        </div>
        <Link to="/approvals" className="relative shrink-0 flex items-center gap-2 rounded-full bg-white shadow px-4 py-2 font-bold text-teal-900 hover:shadow-lg">
          <span>✅</span><span>Approvals</span>
          {pendingStudents > 0 && (
            <span className="absolute -top-2 -right-2 min-w-[22px] h-[22px] px-1 grid place-items-center rounded-full bg-rose-500 text-white text-xs font-bold">
              {pendingStudents > 99 ? '99+' : pendingStudents}
            </span>)}
        </Link>
      </div>
      {err && <p className="bg-red-50 text-red-700 rounded-lg px-3 py-2 text-sm">Could not load equipment: {err}</p>}

      <div className="flex-1 grid grid-cols-2 md:grid-cols-3 auto-rows-fr gap-3">
=======
  const stats = useMemo(() => ({
    total: items.length,
    available: items.filter(i => i.status === 'available').length,
    borrowed: items.filter(i => i.status === 'borrowed').length,
    unavailable: items.filter(i => i.status === 'maintenance' || i.status === 'missing').length,
    pending: reqs.filter(r => r.status === 'pending').length,
    overdue: reqs.filter(r => isLate(r.status, r.due_at, r.due_date)).length,
  }), [items, reqs, tick])

  const card = (label: string, value: number, color: string, to: string) => (
    <Link to={to} className={`block rounded-2xl p-4 text-white shadow hover:shadow-xl hover:-translate-y-0.5 transition ${color}`}>
      <p className="text-3xl font-extrabold">{value}</p><p className="text-sm opacity-90">{label} →</p>
    </Link>)
  const actions = reqs.filter(r => r.status === 'pending' || isLate(r.status, r.due_at, r.due_date)).slice(0, 6)

  if (loading) return <p className="p-4">Loading dashboard…</p>
  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-extrabold text-teal-900">Admin dashboard</h1>
        <p className="text-stone-600">Welcome, {profile?.full_name}. Tap a card to see its list.</p>
      </div>
      {err && <p className="bg-red-50 text-red-700 rounded-lg px-3 py-2 text-sm">Could not load equipment: {err}</p>}

      <Link to="/approvals" className="flex items-center gap-3 rounded-2xl bg-white/90 shadow p-4 hover:shadow-lg">
        <span className="text-2xl">✅</span>
        <span className="font-bold text-teal-900 mr-auto">Student approvals</span>
        {pendingStudents > 0
          ? <span className="bg-rose-500 text-white rounded-full px-3 py-0.5 text-sm font-bold">{pendingStudents} waiting</span>
          : <span className="text-sm text-stone-500">No one waiting</span>}
        <span className="text-teal-800">→</span>
      </Link>

      <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-3">
>>>>>>> d14dc3a1411ecd8e43a0854c9c4ffeeafec701ba
        {card('Total items', stats.total, 'bg-teal-700', '/list/total')}
        {card('Available', stats.available, 'bg-emerald-600', '/list/available')}
        {card('Borrowed', stats.borrowed, 'bg-indigo-700', '/list/borrowed')}
        {card('Pending requests', stats.pending, 'bg-amber-500', '/list/pending')}
        {card('Overdue', stats.overdue, 'bg-rose-600', '/list/overdue')}
        {card('Maintenance / missing', stats.unavailable, 'bg-stone-600', '/list/unavailable')}
      </div>
<<<<<<< HEAD
=======

      <section className="bg-white/90 rounded-2xl shadow p-4">
        <Link to="/requests" className="flex items-center mb-3">
          <h2 className="font-bold text-teal-900 mr-auto">Action required</h2>
          <span className="text-sm underline text-teal-800">Open requests &amp; returns →</span>
        </Link>
        {actions.length === 0 ? <p className="text-stone-500 text-sm">Nothing to do right now.</p> : (
          <ul className="divide-y text-sm">
            {actions.map(r => (
              <li key={r.id} className="py-2 flex flex-wrap items-center gap-2">
                <span className={`rounded-full px-2 py-0.5 text-xs font-semibold ${r.status === 'pending' ? 'bg-amber-100 text-amber-800' : 'bg-rose-100 text-rose-700'}`}>{r.status === 'pending' ? 'Pending' : 'Overdue'}</span>
                <span className="font-medium">{r.equipment?.name} ({r.equipment?.code})</span>
                <span className="text-stone-600">{r.profiles?.full_name}{r.profiles?.program ? ` · ${r.profiles.program}` : ''}</span>
                <span className="ml-auto text-stone-500">{r.status === 'pending' ? 'waiting for approval' : `was due ${fmtDue(r.due_at, r.due_date)}`}</span>
              </li>))}
          </ul>)}
      </section>
>>>>>>> d14dc3a1411ecd8e43a0854c9c4ffeeafec701ba
    </div>)
}