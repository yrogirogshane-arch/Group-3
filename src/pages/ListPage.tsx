import { useEffect, useState } from 'react'
import { Link, Navigate, useParams } from 'react-router-dom'
import { supabase } from '../lib/supabase'
import { useAuth } from '../auth'
import { useLive } from '../live'
import { fmtDue, isLate } from '../types'

type Eq = { id: number; code: string; name: string; condition: string; status: string; categories?: { name: string } | null }
type Rq = { id: number; status: string; due_date: string; due_at: string | null; date_requested: string; borrower_id: string
  equipment?: { name: string; code: string } | null; profiles?: { full_name: string; student_id: string | null; program: string | null } | null }

const TITLES: Record<string, string> = {
  total: 'Total items', available: 'Available items', borrowed: 'Currently borrowed', pending: 'Pending requests',
  overdue: 'Overdue', unavailable: 'Maintenance / missing',
}
const EQ_KINDS = ['total', 'available', 'unavailable']
const when = (iso: string) => new Date(iso).toLocaleString([], { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' })
const box = 'bg-white/95 border border-stone-200 rounded-2xl shadow p-4'

export default function ListPage() {
  const { kind = '' } = useParams()
  const { profile } = useAuth()
  const staff = profile?.role !== 'student'
  const [eq, setEq] = useState<Eq[]>([])
  const [rq, setRq] = useState<Rq[]>([])
  const [q, setQ] = useState('')
  const [sent, setSent] = useState<Set<number>>(new Set())
  const [msg, setMsg] = useState('')
  const [, setTick] = useState(0)
  const isEq = EQ_KINDS.includes(kind)

  const load = async () => {
    if (!TITLES[kind]) return
    if (isEq) {
      const { data } = await supabase.from('equipment').select('id,code,name,condition,status,categories(name)').order('name').range(0, 1999)
      setEq((data ?? []) as unknown as Eq[])
    } else {
      const { data } = await supabase.from('borrow_requests').select('*, equipment(name,code), profiles(full_name,student_id,program)').order('date_requested', { ascending: false })
      setRq((data ?? []) as unknown as Rq[])
    }
  }
  useLive(load, ['equipment', 'borrow_requests'], [kind])
  useEffect(() => { const t = setInterval(() => setTick(n => n + 1), 20000); return () => clearInterval(t) }, [])

  const has = (s: string) => s.toLowerCase().includes(q.toLowerCase())
  const eqRows = eq.filter(e =>
    (kind === 'total' || (kind === 'available' ? e.status === 'available' : e.status === 'maintenance' || e.status === 'missing')) && has(`${e.name} ${e.code}`))
  const rqRows = rq.filter(r =>
    (kind === 'pending' ? r.status === 'pending' : kind === 'borrowed' ? r.status === 'borrowed' : isLate(r.status, r.due_at, r.due_date))
    && has(`${r.equipment?.name} ${r.equipment?.code} ${r.profiles?.full_name} ${r.profiles?.student_id}`))
  const grouped = Object.values(eqRows.reduce<Record<string, { name: string; cat: string; n: number }>>((acc, e) => {
    const g = acc[e.name] ?? { name: e.name, cat: e.categories?.name ?? '—', n: 0 }
    g.n++; acc[e.name] = g; return acc
  }, {}))

  const remind = async (r: Rq) => {
    const { error } = await supabase.from('notifications').insert({
      user_id: r.borrower_id, title: 'Overdue item', link: '/requests',
      body: `${r.equipment?.name ?? 'Your item'} was due ${fmtDue(r.due_at, r.due_date)}. Please return it to the admin now.`,
    })
    if (error) setMsg(error.message); else { setMsg('Reminder sent.'); setSent(new Set(sent).add(r.id)) }
  }

  if (!TITLES[kind]) return <Navigate to="/" />
  const count = isEq ? (staff ? eqRows.length : grouped.length) : rqRows.length
  return (
    <div className="space-y-4">
      <div className="rounded-2xl bg-gradient-to-r from-sky-500 to-indigo-600 text-white p-5 flex flex-wrap items-center justify-between gap-2 shadow">
        <h1 className="text-2xl font-extrabold">{TITLES[kind]}</h1>
        <Link to="/" className="bg-white text-indigo-700 rounded-full px-4 py-1.5 text-sm font-medium">← Back to Home</Link>
      </div>
      <div className="flex flex-wrap items-center gap-3">
        <input className="flex-1 min-w-[10rem] border border-stone-300 rounded-xl px-3 py-2.5 bg-white" placeholder="Search…" value={q} onChange={e => setQ(e.target.value)} />
        <span className="text-sm text-stone-600">{count} shown</span>
      </div>
      {msg && <p className="text-sm bg-teal-50 border border-teal-200 rounded-xl p-3">{msg}</p>}

      <ul className="grid gap-3 md:grid-cols-2">
        {isEq && staff && eqRows.slice(0, 300).map(e => (
          <li key={e.id} className={box}>
            <div className="flex items-start gap-2"><p className="font-semibold text-teal-900 mr-auto">{e.name}</p><span className="font-mono text-xs text-stone-500">{e.code}</span></div>
            <p className="text-sm text-stone-600">{e.categories?.name ?? '—'} · {e.condition} · {e.status}</p>
          </li>))}
        {isEq && !staff && grouped.map(g => (
          <li key={g.name} className={`${box} flex items-center gap-3`}>
            <div className="mr-auto"><p className="font-semibold text-teal-900">{g.name}</p><p className="text-xs text-stone-500">{g.cat} · {g.n} available</p></div>
            <Link to="/equipment" className="bg-teal-700 text-white rounded-lg px-4 py-2 text-sm font-semibold">Request</Link>
          </li>))}
        {!isEq && rqRows.map(r => (
          <li key={r.id} className={`${box} space-y-1 ${kind === 'overdue' ? '!bg-red-50 !border-red-200' : ''}`}>
            <p className="font-semibold text-teal-900">{r.equipment?.name}{staff && ` (${r.equipment?.code})`}</p>
            {staff && <p className="text-sm text-stone-600">{r.profiles?.full_name} ({r.profiles?.student_id})</p>}
            <p className="text-sm text-stone-600">{kind === 'pending' ? `Requested ${when(r.date_requested)}` : `Due ${fmtDue(r.due_at, r.due_date)}`}</p>
            {staff && kind === 'overdue' && (
              <button disabled={sent.has(r.id)} onClick={() => remind(r)} className="mt-1 bg-rose-600 hover:bg-rose-700 disabled:opacity-50 text-white rounded-lg px-4 py-2 text-sm font-semibold">
                {sent.has(r.id) ? 'Reminder sent' : 'Send reminder'}</button>)}
          </li>))}
      </ul>
      {count === 0 && <p className="text-stone-500 text-sm">Nothing here.</p>}
    </div>)
}