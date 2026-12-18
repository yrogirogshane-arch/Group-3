import { useEffect, useMemo, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { supabase } from '../lib/supabase'
import { useAuth } from '../auth'
import { useLive } from '../live'
import { fmtDue, isLate } from '../types'
import { inScope, lateBy, sendItemNotice, sendOverdueNotice } from '../monitor'

type Eq = { id: number; name: string; status: string; condition: string; programs?: string | null; categories?: { name: string } | null }
type Req = {
  id: number; status: string; due_date: string; due_at: string | null; date_requested: string; date_borrowed: string | null
  borrower_id: string; equipment_id: number
  equipment?: { id: number; name: string; programs?: string | null } | null
  profiles?: { full_name: string; program?: string | null; student_id?: string | null; year_section?: string | null } | null
}

const TITLES: Record<string, string> = {
  total: 'All equipment', available: 'Available equipment', borrowed: 'Borrowed equipment',
  pending: 'Pending requests', overdue: 'Overdue items', unavailable: 'Maintenance / missing',
}
const chip = (s: string) => s === 'available' ? 'bg-emerald-100 text-emerald-800'
  : s === 'borrowed' ? 'bg-indigo-100 text-indigo-800'
  : s === 'pending' ? 'bg-amber-100 text-amber-800'
  : s === 'approved' ? 'bg-sky-100 text-sky-800'
  : s === 'returned' ? 'bg-stone-200 text-stone-700'
  : 'bg-rose-100 text-rose-800'
const when = (iso: string) => new Date(iso).toLocaleString([], { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' })
const red = 'bg-rose-600 hover:bg-rose-700 disabled:opacity-60 text-white font-semibold rounded-lg px-4 py-2 text-sm'

export default function AdminList() {
  const { kind = 'total' } = useParams()
  const { profile } = useAuth()
  const myProg = profile?.role === 'admin' ? '' : (profile?.program ?? '')
  const [eq, setEq] = useState<Eq[]>([])
  const [reqs, setReqs] = useState<Req[]>([])
  const [loading, setLoading] = useState(true)
  const [err, setErr] = useState('')
  const [tick, setTick] = useState(0)
  const [sent, setSent] = useState<Set<string>>(new Set())
  const [busy, setBusy] = useState(false)
  const [notice, setNotice] = useState<{ ok: boolean; text: string } | null>(null)

  const load = async () => {
    const [e, r] = await Promise.all([
      supabase.from('equipment').select('id,name,status,condition,programs,categories(name)').order('name').range(0, 1999),
      supabase.from('borrow_requests')
        .select('*, equipment(id,name,programs), profiles(full_name,program,student_id,year_section)')
        .order('date_requested', { ascending: false }),
    ])
    if (e.error) setErr(e.error.message); else { setErr(''); setEq((e.data ?? []) as unknown as Eq[]) }
    if (!r.error) setReqs((r.data ?? []) as unknown as Req[])
    setLoading(false)
  }
  useLive(load, ['equipment', 'borrow_requests'], [], 5000)
  useEffect(() => { const t = setInterval(() => setTick(n => n + 1), 20000); return () => clearInterval(t) }, [])

  const myEq = useMemo(() => eq.filter(i => inScope(i.programs, myProg)), [eq, myProg])
  const myReqs = useMemo(() => reqs.filter(r => inScope(r.equipment?.programs, myProg)), [reqs, myProg])
  const borrowerOf = useMemo(() => {
    const m = new Map<number, Req>()
    for (const r of myReqs) if (r.status === 'borrowed' && !m.has(r.equipment_id)) m.set(r.equipment_id, r)
    return m
  }, [myReqs])
  // whoever had the item most recently, even if it was already returned
  const lastBorrowerOf = useMemo(() => {
    const m = new Map<number, Req>()
    for (const r of myReqs) {
      if (!r.date_borrowed) continue
      const cur = m.get(r.equipment_id)
      if (!cur || r.date_borrowed > cur.date_borrowed!) m.set(r.equipment_id, r)
    }
    return m
  }, [myReqs])
  const overdue = useMemo(() => myReqs.filter(r => isLate(r.status, r.due_at, r.due_date)), [myReqs, tick])
  const pending = myReqs.filter(r => r.status === 'pending')
  const history = myReqs.filter(r => ['approved', 'borrowed', 'returned'].includes(r.status))

  const send = async (key: string, student: string, job: () => PromiseLike<{ error: { message: string } | null }>) => {
    setBusy(true)
    const { error } = await job()
    setBusy(false)
    if (error) { setNotice({ ok: false, text: 'Could not send: ' + error.message }); return }
    setSent(s => new Set(s).add(key))
    setNotice({ ok: true, text: `Notice sent to ${student}.` })
  }
  const notifyAll = async () => {
    setBusy(true)
    let ok = 0
    for (const r of overdue) {
      const { error } = await sendOverdueNotice(r.borrower_id, r.equipment?.name ?? 'Your item')
      if (!error) { ok++; setSent(s => new Set(s).add('late' + r.id)) }
    }
    setBusy(false)
    setNotice({ ok: ok > 0, text: ok ? `Sent ${ok} overdue notice${ok > 1 ? 's' : ''}.` : 'Could not send notices.' })
  }

  const equipmentRow = (i: Eq) => {
    const b = borrowerOf.get(i.id)
    const broken = i.status === 'missing' || i.status === 'maintenance'
    const last = broken ? lastBorrowerOf.get(i.id) : undefined
    const key = 'item' + i.id
    return (
      <li key={i.id} className="bg-white/95 border border-stone-200 rounded-2xl shadow p-3 flex flex-wrap items-center gap-2">
        <span className="font-semibold text-teal-900">{i.name}</span>
        <span className="text-xs text-stone-500">{i.categories?.name ?? ''}</span>
        <span className={`ml-auto rounded-full px-2 py-0.5 text-xs font-semibold capitalize ${chip(i.status)}`}>{i.status}</span>
        <div className="w-full text-xs text-stone-600">
          Condition: {i.condition} · For: {i.programs ?? 'All programs'}
          {b && <> · 👤 {b.profiles?.full_name} ({b.profiles?.program ?? '—'}) · due {fmtDue(b.due_at, b.due_date)}</>}
        </div>
        {broken && (last ? (
          <>
            <span className="text-sm text-stone-600 mr-auto">Last borrowed by 👤 {last.profiles?.full_name}</span>
            <button disabled={busy} className={red}
              onClick={() => send(key, last.profiles?.full_name ?? 'the student', () => sendItemNotice(last.borrower_id, i.name, i.status))}>
              {sent.has(key) ? '✓ Sent (send again)' : i.status === 'missing' ? 'Missing item' : 'Under maintenance'}
            </button>
          </>
        ) : <span className="w-full text-xs text-stone-500">No borrowing record, so there is no student to notify.</span>)}
      </li>)
  }

  const requestRow = (r: Req, showStatus = false) => (
    <li key={r.id} className="bg-white/95 border border-stone-200 rounded-2xl shadow p-3 flex flex-wrap items-center gap-2 text-sm">
      <span className="font-semibold text-teal-900">{r.equipment?.name}</span>
      {showStatus && <span className={`rounded-full px-2 py-0.5 text-xs font-semibold capitalize ${chip(r.status)}`}>{r.status}</span>}
      <span className="w-full text-stone-600">
        👤 {r.profiles?.full_name}{r.profiles?.program ? ` · ${r.profiles.program}` : ''}{r.profiles?.year_section ? ` · ${r.profiles.year_section}` : ''}
      </span>
      <span className="w-full text-xs text-stone-500">Requested {when(r.date_requested)}</span>
    </li>)

  if (loading) return <p className="p-4">Loading…</p>
  const list = kind === 'total' ? myEq
    : kind === 'available' ? myEq.filter(i => i.status === 'available')
    : kind === 'borrowed' ? myEq.filter(i => i.status === 'borrowed')
    : kind === 'unavailable' ? myEq.filter(i => i.status === 'maintenance' || i.status === 'missing')
    : []

  return (
    <div className="space-y-4">
      <div className="rounded-2xl bg-gradient-to-r from-sky-500 to-indigo-600 text-white p-5 shadow">
        <h1 className="text-2xl font-extrabold">{TITLES[kind] ?? 'List'}</h1>
      </div>
      {err && <p className="bg-red-50 text-red-700 rounded-lg px-3 py-2 text-sm">{err}</p>}
      {notice && <p className={`text-sm rounded-lg px-3 py-2 ${notice.ok ? 'bg-emerald-50 text-emerald-800' : 'bg-red-50 text-red-700'}`}>{notice.text}</p>}

      {['total', 'available', 'borrowed', 'unavailable'].includes(kind) && (
        <ul className="space-y-2">
          {list.map(equipmentRow)}
          {list.length === 0 && <li className="text-stone-500 text-sm">Nothing here right now.</li>}
        </ul>)}

      {kind === 'overdue' && (<>
        <div className="flex items-center gap-2">
          <p className="text-sm text-stone-600 mr-auto">Items not handed back in time.</p>
          {overdue.length > 1 && <button disabled={busy} onClick={notifyAll} className={red}>Notify all ({overdue.length})</button>}
        </div>
        <ul className="space-y-2">
          {overdue.map(r => (
            <li key={r.id} className="bg-white/95 border border-rose-200 rounded-2xl shadow p-3 flex flex-wrap items-center gap-2 text-sm">
              <span className="font-semibold text-teal-900">{r.equipment?.name}</span>
              <span className="ml-auto rounded-full bg-rose-100 text-rose-700 px-2 py-0.5 text-xs font-bold">Late by {lateBy(r.due_at, r.due_date)}</span>
              <span className="w-full text-stone-600">👤 {r.profiles?.full_name}{r.profiles?.program ? ` · ${r.profiles.program}` : ''}{r.profiles?.year_section ? ` · ${r.profiles.year_section}` : ''}</span>
              <span className="text-xs text-stone-500 mr-auto">Was due {fmtDue(r.due_at, r.due_date)}</span>
              <button disabled={busy} className={red}
                onClick={() => send('late' + r.id, r.profiles?.full_name ?? 'the student', () => sendOverdueNotice(r.borrower_id, r.equipment?.name ?? 'Your item'))}>
                {sent.has('late' + r.id) ? '✓ Sent (send again)' : 'Send notice'}
              </button>
            </li>))}
          {overdue.length === 0 && <li className="text-stone-500 text-sm">No overdue items. 🎉</li>}
        </ul>
      </>)}

      {kind === 'pending' && (<>
        <div className="flex items-center gap-2">
          <h2 className="font-bold text-teal-900 mr-auto">Waiting for approval ({pending.length})</h2>
          <Link to="/requests" className="text-sm underline text-teal-800">Open requests &amp; returns →</Link>
        </div>
        <ul className="space-y-2">
          {pending.map(r => requestRow(r))}
          {pending.length === 0 && <li className="text-stone-500 text-sm">No pending requests.</li>}
        </ul>
        <h2 className="font-bold text-teal-900 pt-2">History: approved requests ({history.length})</h2>
        <ul className="space-y-2">
          {history.map(r => requestRow(r, true))}
          {history.length === 0 && <li className="text-stone-500 text-sm">No approved requests yet.</li>}
        </ul>
      </>)}
    </div>)
}