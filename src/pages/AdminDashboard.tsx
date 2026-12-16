import { useEffect, useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { supabase } from '../lib/supabase'
import { useAuth } from '../auth'
import { useLive } from '../live'
import { useNotify } from '../notify'
import { isLate } from '../types'
import { inScope } from '../monitor'

type Item = { id: number; status: string; programs?: string | null }
type Req = { id: number; status: string; due_date: string; due_at: string | null; equipment?: { programs?: string | null } | null }

export default function AdminDashboard() {
  const { profile } = useAuth()
  const { pendingStudents } = useNotify()
  const myProg = profile?.program ?? ''
  const [items, setItems] = useState<Item[]>([])
  const [reqs, setReqs] = useState<Req[]>([])
  const [loading, setLoading] = useState(true)
  const [err, setErr] = useState('')
  const [tick, setTick] = useState(0)

  const load = async () => {
    const [eq, rq] = await Promise.all([
      supabase.from('equipment').select('id,status,programs').range(0, 1999),
      supabase.from('borrow_requests').select('id,status,due_date,due_at,equipment(programs)'),
    ])
    if (eq.error) setErr(eq.error.message); else { setErr(''); setItems((eq.data ?? []) as Item[]) }
    if (!rq.error) setReqs((rq.data ?? []) as unknown as Req[])
    setLoading(false)
  }
  useLive(load, ['equipment', 'borrow_requests'], [], 5000)
  useEffect(() => { const t = setInterval(() => setTick(n => n + 1), 20000); return () => clearInterval(t) }, [])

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
        {card('Total items', stats.total, 'bg-teal-700', '/list/total')}
        {card('Available', stats.available, 'bg-emerald-600', '/list/available')}
        {card('Borrowed', stats.borrowed, 'bg-indigo-700', '/list/borrowed')}
        {card('Pending requests', stats.pending, 'bg-amber-500', '/list/pending')}
        {card('Overdue', stats.overdue, 'bg-rose-600', '/list/overdue')}
        {card('Maintenance / missing', stats.unavailable, 'bg-stone-600', '/list/unavailable')}
      </div>
    </div>)
}