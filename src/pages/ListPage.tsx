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
const ago = (iso: string) => {
  const m = Math.max(0, Math.round((Date.now() - new Date(iso).getTime()) / 60000))
  if (m < 60) return `${m} min ago`
  if (m < 1440) return `${Math.round(m / 60)} hr ago`
  const d = Math.round(m / 1440); return `${d} day${d === 1 ? '' : 's'} ago`
}
const initials = (n?: string | null) => (n ?? '?').split(/\s+/).filter(Boolean).slice(0, 2).map(w => w[0]?.toUpperCase()).join('') || '?'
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
  const [bad, setBad] = useState(false) // true = show the message in red
  const [open, setOpen] = useState<Set<string>>(new Set())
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

  const stock = Object.values(eqRows.reduce<Record<string, { name: string; cat: string; units: Eq[] }>>((acc, e) => {
    const g = acc[e.name] ?? { name: e.name, cat: e.categories?.name ?? '—', units: [] }
    g.units.push(e); acc[e.name] = g; return acc
  }, {})).sort((a, b) => a.name.localeCompare(b.name))
  const toggle = (name: string) => { const n = new Set(open); n.has(name) ? n.delete(name) : n.add(name); setOpen(n) }
  const chip: Record<string, string> = {
    available: 'bg-emerald-50 text-emerald-800 border-emerald-200',
    borrowed: 'bg-amber-50 text-amber-800 border-amber-200',
    maintenance: 'bg-rose-50 text-rose-800 border-rose-200',
    missing: 'bg-rose-50 text-rose-800 border-rose-200',
  }
  const bar: Record<string, string> = { available: 'bg-emerald-500', borrowed: 'bg-amber-400', maintenance: 'bg-rose-500', missing: 'bg-rose-500' }

  const decide = async (r: Rq, status: 'approved' | 'rejected') => {
    const { error } = await supabase.from('borrow_requests').update({ status }).eq('id', r.id)
    setBad(!!error || status === 'rejected')
    setMsg(error ? error.message : status === 'approved' ? 'Request approved.' : 'Request rejected.')
    load()
  }
  const approveAll = async () => {
    const ids = rqRows.filter(r => r.equipment).map(r => r.id)
    if (!ids.length) return
    const { error } = await supabase.from('borrow_requests').update({ status: 'approved' }).in('id', ids)
    setBad(!!error)
    setMsg(error ? error.message : `${ids.length} requests approved.`)
    load()
  }

  const remind = async (r: Rq) => {
    const { error } = await supabase.from('notifications').insert({
      user_id: r.borrower_id, title: 'Overdue item', link: '/requests',
      body: `${r.equipment?.name ?? 'Your item'} was due ${fmtDue(r.due_at, r.due_date)}. Please return it to the admin now.`,
    })
    setBad(!!error)
    if (error) setMsg(error.message); else { setMsg('Reminder sent.'); setSent(new Set(sent).add(r.id)) }
  }

  if (!TITLES[kind]) return <Navigate to="/" />
  const count = isEq ? (staff ? stock.length : grouped.length) : rqRows.length
  return (
    <div className="space-y-4">
      <div className="rounded-2xl bg-gradient-to-r from-sky-500 to-indigo-600 text-white p-5 flex flex-wrap items-center justify-between gap-2 shadow">
        <h1 className="text-2xl font-extrabold">{TITLES[kind]}</h1>
        <Link to="/" className="bg-white text-indigo-700 rounded-full px-4 py-1.5 text-sm font-medium">← Back to Home</Link>
      </div>
      <div className="flex flex-wrap items-center gap-3">
        <input className="flex-1 min-w-[10rem] border border-stone-300 rounded-xl px-3 py-2.5 bg-white" placeholder="Search…" value={q} onChange={e => setQ(e.target.value)} />
        {kind === 'pending' && staff && rqRows.some(r => r.equipment) && (
          <button onClick={approveAll} className="bg-teal-700 hover:bg-teal-800 text-white rounded-xl px-4 py-2.5 text-sm font-semibold">✓ Approve all</button>)}
        <span className="text-sm text-stone-600">{isEq && staff ? `${count} items · ${eqRows.length} units` : `${count} shown`}</span>
      </div>
      {msg && <p className={`text-sm rounded-xl p-3 border font-medium ${bad ? 'bg-rose-50 border-rose-300 text-rose-700' : 'bg-emerald-50 border-emerald-300 text-emerald-800'}`}>{bad ? '✕ ' : '✓ '}{msg}</p>}

      <ul className={`grid gap-3 ${kind === 'pending' && staff ? '' : 'md:grid-cols-2'}`}>
        {isEq && staff && stock.map(g => {
          const total = g.units.length
          const cnt = (st: string) => g.units.filter(u => u.status === st).length
          const avail = cnt('available'), borrowed = cnt('borrowed'), bad = cnt('maintenance') + cnt('missing')
          const low = avail === 0 || avail / total <= 0.25
          const isOpen = open.has(g.name)
          return (
            <li key={g.name} className={`${box} !p-0 overflow-hidden ${isOpen ? 'md:col-span-2' : ''}`}>
              <button type="button" onClick={() => toggle(g.name)} className="w-full text-left p-4 space-y-3 hover:bg-amber-50/50">
                <div className="flex items-start gap-3">
                  <div className="mr-auto min-w-0">
                    <p className="font-bold text-teal-900 truncate">{g.name}</p>
                    <span className="inline-block mt-1 text-[11px] bg-cyan-50 text-cyan-800 border border-cyan-200 rounded-full px-2 py-0.5">{g.cat}</span>
                  </div>
                  <div className="text-right shrink-0">
                    <p className={`text-3xl font-extrabold leading-none ${low ? 'text-rose-600' : 'text-teal-800'}`}>{avail}<span className="text-base font-semibold text-stone-400">/{total}</span></p>
                    <p className="text-[11px] text-stone-500 mt-1">{low ? (avail === 0 ? 'Out of stock' : 'Low stock') : 'in stock'}</p>
                  </div>
                </div>
                <div className="flex h-2 rounded-full overflow-hidden bg-stone-200">
                  {(['available', 'borrowed', 'maintenance'] as const).map(st => {
                    const n = st === 'maintenance' ? bad : cnt(st)
                    return n ? <div key={st} className={bar[st]} style={{ width: `${(n / total) * 100}%` }} /> : null
                  })}
                </div>
                <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-stone-600">
                  <span><span className="inline-block w-2 h-2 rounded-full bg-emerald-500 mr-1" />{avail} available</span>
                  {borrowed > 0 && <span><span className="inline-block w-2 h-2 rounded-full bg-amber-400 mr-1" />{borrowed} borrowed</span>}
                  {bad > 0 && <span><span className="inline-block w-2 h-2 rounded-full bg-rose-500 mr-1" />{bad} maintenance/missing</span>}
                  <span className="ml-auto text-teal-800 font-semibold">{isOpen ? 'Hide units ▲' : 'Show units ▼'}</span>
                </div>
              </button>
              {isOpen && (
                <div className="border-t border-stone-200 bg-stone-50/70 p-4 grid gap-2 grid-cols-2 sm:grid-cols-3 md:grid-cols-4">
                  {g.units.map(u => (
                    <div key={u.id} className={`rounded-lg border px-2.5 py-1.5 ${chip[u.status] ?? 'bg-stone-100 text-stone-700 border-stone-200'}`}>
                      <p className="font-mono text-xs font-bold">{u.code}</p>
                      <p className="text-[11px] capitalize">{u.status} · {u.condition}</p>
                    </div>))}
                </div>)}
            </li>)
        })}
        {isEq && !staff && grouped.map(g => (
          <li key={g.name} className={`${box} flex items-center gap-3`}>
            <div className="mr-auto"><p className="font-semibold text-teal-900">{g.name}</p><p className="text-xs text-stone-500">{g.cat} · {g.n} available</p></div>
            <Link to="/equipment" className="bg-teal-700 text-white rounded-lg px-4 py-2 text-sm font-semibold">Request</Link>
          </li>))}
        {!isEq && kind === 'pending' && staff && rqRows.map(r => (
          <li key={r.id} className={`${box} flex flex-wrap items-center gap-3`}>
            <div className="w-11 h-11 rounded-full bg-teal-100 text-teal-800 font-bold flex items-center justify-center shrink-0">{initials(r.profiles?.full_name)}</div>
            <div className="mr-auto min-w-0">
              <p className="font-semibold text-teal-900">
                {r.equipment ? r.equipment.name : 'Item no longer in inventory'}
                {r.equipment && <span className="ml-2 font-mono text-xs bg-stone-100 text-stone-600 rounded px-1.5 py-0.5">{r.equipment.code}</span>}
              </p>
              <p className="text-sm text-stone-600 truncate">{r.profiles?.full_name} · {r.profiles?.student_id}{r.profiles?.program ? ` · ${r.profiles.program}` : ''}</p>
              <p className="text-xs text-stone-500">Requested {ago(r.date_requested)}</p>
            </div>
            <div className="flex gap-2 shrink-0">
              <button onClick={() => decide(r, 'rejected')} className="bg-rose-600 hover:bg-rose-700 text-white rounded-lg px-4 py-2 text-sm font-semibold">✕ Reject</button>
              <button disabled={!r.equipment} onClick={() => decide(r, 'approved')} className="bg-teal-700 hover:bg-teal-800 disabled:opacity-40 text-white rounded-lg px-4 py-2 text-sm font-semibold">✓ Approve</button>
            </div>
          </li>))}
        {!isEq && !(kind === 'pending' && staff) && rqRows.map(r => (
          <li key={r.id} className={`${box} space-y-1 ${kind === 'overdue' ? '!bg-red-50 !border-red-200' : ''}`}>
            <p className="font-semibold text-teal-900">{r.equipment ? `${r.equipment.name}${staff ? ` (${r.equipment.code})` : ''}` : 'Item no longer in inventory'}</p>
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