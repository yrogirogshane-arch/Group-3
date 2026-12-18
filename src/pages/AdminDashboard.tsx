import { useEffect, useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { supabase } from '../lib/supabase'
import { useAuth } from '../auth'
import { useLive } from '../live'
import { useNotify } from '../notify'
import { isLate } from '../types'
import { groupsFor, inGroup, inScope, labelOf, lateBy, sendOverdueNotice } from '../monitor'

type Item = { id: number; status: string; programs?: string | null }
type Req = {
  id: number; status: string; due_date: string; due_at: string | null; borrower_id: string
  equipment?: { name: string; programs?: string | null } | null
  profiles?: { full_name: string; program?: string | null; year_section?: string | null } | null
}

export default function AdminDashboard() {
  const { profile } = useAuth()
  const { pendingStudents } = useNotify()
  const myProg = profile?.role === 'admin' ? '' : (profile?.program ?? '')
  const [items, setItems] = useState<Item[]>([])
  const [reqs, setReqs] = useState<Req[]>([])
  const [loading, setLoading] = useState(true)
  const [err, setErr] = useState('')
  const [tick, setTick] = useState(0)
  const [busy, setBusy] = useState<number | null>(null)
  const [sent, setSent] = useState<Set<number>>(new Set())
  const [notice, setNotice] = useState<{ ok: boolean; text: string } | null>(null)

  const load = async () => {
    const [eq, rq] = await Promise.all([
      supabase.from('equipment').select('id,status,programs').range(0, 1999),
      supabase.from('borrow_requests').select('*, equipment(name,programs), profiles(full_name,program,year_section)'),
    ])
    if (eq.error) setErr(eq.error.message); else { setErr(''); setItems((eq.data ?? []) as Item[]) }
    if (!rq.error) setReqs((rq.data ?? []) as unknown as Req[])
    setLoading(false)
  }
  useLive(load, ['equipment', 'borrow_requests'], [], 5000)
  useEffect(() => { const t = setInterval(() => setTick(n => n + 1), 20000); return () => clearInterval(t) }, [])

  const stats = useMemo(() => {
    const mine = items.filter(i => inScope(i.programs, myProg))
    return {
      total: mine.length,
      available: mine.filter(i => i.status === 'available').length,
      borrowed: mine.filter(i => i.status === 'borrowed').length,
      unavailable: mine.filter(i => i.status === 'maintenance' || i.status === 'missing').length,
      pending: reqs.filter(r => r.status === 'pending' && inScope(r.equipment?.programs, myProg)).length,
    }
  }, [items, reqs, myProg])

  const overdue = useMemo(
    () => reqs.filter(r => inScope(r.equipment?.programs, myProg) && isLate(r.status, r.due_at, r.due_date)),
    [reqs, myProg, tick])
  const groups = useMemo(() => groupsFor(myProg, items.map(i => i.programs)), [items, myProg])

  const notify = async (r: Req) => {
    setBusy(r.id)
    const { error } = await sendOverdueNotice(r.borrower_id, r.equipment?.name ?? 'Your item', '')
    setBusy(null)
    if (error) { setNotice({ ok: false, text: 'Could not send: ' + error.message }); return }
    setSent(s => new Set(s).add(r.id))
    setNotice({ ok: true, text: `Notice sent to ${r.profiles?.full_name ?? 'the student'}.` })
  }

  const buttons = [
    ['Total items', stats.total, 'bg-teal-700', '/list/total'],
    ['Available', stats.available, 'bg-emerald-600', '/list/available'],
    ['Borrowed', stats.borrowed, 'bg-indigo-700', '/list/borrowed'],
    ['Pending requests', stats.pending, 'bg-amber-500', '/list/pending'],
    ['Maintenance / missing', stats.unavailable, 'bg-stone-600', '/list/unavailable'],
  ] as const

  if (loading) return <p className="p-4">Loading dashboard…</p>
  return (
    <div className="space-y-4">
      <div className="flex items-start gap-3">
        <div className="mr-auto">
          <h1 className="text-xl font-extrabold text-teal-900">Admin dashboard{myProg ? ` · ${myProg}` : ''}</h1>
          <p className="text-sm text-stone-600">Welcome, {profile?.full_name}. Programs you monitor and their overdue students.</p>
        </div>
        <Link to="/approvals" className="relative shrink-0 flex items-center gap-2 rounded-full bg-white shadow px-3 py-1.5 text-sm font-bold text-teal-900 hover:shadow-lg">
          <span>✅</span><span>Approvals</span>
          {pendingStudents > 0 && (
            <span className="absolute -top-2 -right-2 min-w-[22px] h-[22px] px-1 grid place-items-center rounded-full bg-rose-500 text-white text-xs font-bold">
              {pendingStudents > 99 ? '99+' : pendingStudents}
            </span>)}
        </Link>
      </div>
      {err && <p className="bg-red-50 text-red-700 rounded-lg px-3 py-2 text-sm">Could not load equipment: {err}</p>}
      {notice && <p className={`text-sm rounded-lg px-3 py-2 ${notice.ok ? 'bg-emerald-50 text-emerald-800' : 'bg-red-50 text-red-700'}`}>{notice.text}</p>}

      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3">
        {buttons.map(([label, value, color, to]) => (
          <Link key={label} to={to} className={`flex flex-col justify-center min-h-[7rem] rounded-2xl p-4 text-white shadow hover:shadow-lg ${color}`}>
            <span className="text-4xl font-extrabold leading-none">{value}</span>
            <span className="mt-2 font-semibold">{label} →</span>
          </Link>))}
      </div>

      <div className="grid gap-3 md:grid-cols-2 items-start">
        {groups.map(g => {
          const rows = overdue.filter(r => inGroup(r.equipment?.programs, g))
          return (
            <section key={g} className="bg-white/90 rounded-2xl shadow p-3">
              <div className="flex items-center gap-2 mb-1">
                <h2 className="font-bold text-sm text-teal-900 mr-auto">{labelOf(g)}</h2>
                <span className={`rounded-full px-2 py-0.5 text-xs font-bold ${rows.length ? 'bg-rose-100 text-rose-700' : 'bg-emerald-100 text-emerald-700'}`}>{rows.length} overdue</span>
              </div>
              {rows.length === 0 ? <p className="text-sm text-stone-500">No overdue students. 🎉</p> : (
                <ul className="divide-y">
                  {rows.map(r => (
                    <li key={r.id} className="py-2 flex flex-wrap items-center gap-x-2 gap-y-1 text-sm">
                      <span className="font-semibold">👤 {r.profiles?.full_name}</span>
                      <span className="ml-auto text-xs font-bold text-rose-600">Late by {lateBy(r.due_at, r.due_date)}</span>
                      <span className="w-full text-xs text-stone-600">{r.equipment?.name}{r.profiles?.program ? ` · ${r.profiles.program}` : ''}{r.profiles?.year_section ? ` · ${r.profiles.year_section}` : ''}</span>
                      <button disabled={busy === r.id} onClick={() => notify(r)}
                        className={`rounded-lg px-3 py-1.5 text-xs font-semibold disabled:opacity-60 ${sent.has(r.id) ? 'bg-emerald-100 text-emerald-800' : 'bg-amber-400 hover:bg-amber-500 text-teal-900'}`}>
                        {busy === r.id ? 'Sending…' : sent.has(r.id) ? '✓ Sent (send again)' : '🔔 Send overdue notice'}
                      </button>
                    </li>))}
                </ul>)}
            </section>)
        })}
      </div>
    </div>)
}