import { useEffect, useMemo, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { supabase } from '../lib/supabase'
import { useAuth } from '../auth'
import { useLive } from '../live'
import { fmtDue, isLate } from '../types'
import { inScope, sendOverdueNotice } from '../monitor'

type Eq = { id: number; code: string; name: string; status: string; condition: string; programs?: string | null; categories?: { name: string } | null }
type Req = {
  id: number; status: string; due_date: string; due_at: string | null; date_requested: string
  borrower_id: string; equipment_id: number
  equipment?: { id: number; name: string; code: string; programs?: string | null } | null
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

const dueOf = (r: Req) => r.due_at ? new Date(r.due_at) : new Date(r.due_date + 'T23:59:59')
const lateBy = (r: Req) => {
  const m = Math.max(0, Math.floor((Date.now() - dueOf(r).getTime()) / 60000))
  const d = Math.floor(m / 1440), h = Math.floor((m % 1440) / 60), mm = m % 60
  return d ? `${d}d ${h}h` : h ? `${h}h ${mm}m` : `${mm} min`
}
const when = (iso: string) => new Date(iso).toLocaleString([], { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' })

export default function AdminList() {
  const { kind = 'total' } = useParams()
  const { profile } = useAuth()
  const myProg = profile?.program ?? ''
  const [eq, setEq] = useState<Eq[]>([])
  const [reqs, setReqs] = useState<Req[]>([])
  const [loading, setLoading] = useState(true)
  const [err, setErr] = useState('')
  const [tick, setTick] = useState(0)
  const [sent, setSent] = useState<Set<number>>(new Set())
  const [busy, setBusy] = useState<number | 'all' | null>(null)
  const [notice, setNotice] = useState<{ ok: boolean; text: string } | null>(null)

  const load = async () => {
    const [e, r] = await Promise.all([
      supabase.from('equipment').select('id,code,name,status,condition,programs,categories(name)').order('code').range(0, 1999),
      supabase.from('borrow_requests')
        .select('*, equipment(id,name,code,programs), profiles(full_name,program,student_id,year_section)')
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
  const overdue = useMemo(() => myReqs.filter(r => isLate(r.status, r.due_at, r.due_date)), [myReqs, tick])
  const pending = myReqs.filter(r => r.status === 'pending')
  const history = myReqs.filter(r => ['approved', 'borrowed', 'returned'].includes(r.status))

  const notify = async (r: Req) => {
    setBusy(r.id)
    const { error } = await sendOverdueNotice(r.borrower_id, r.equipment?.name ?? 'Your item', r.equipment?.code ?? '')
    setBusy(null)
    if (error) { setNotice({ ok: false, text: 'Could not send: ' + error.message }); return false }
    setSent(s => new Set(s).add(r.id))
    setNotice({ ok: true, text: `Notice sent to ${r.profiles?.full_name ?? 'the student'}.` })
    return true
  }
  const notifyAll = async () => {
    setBusy('all')
    let ok = 0
    for (const r of overdue) {
      const { error } = await sendOverdueNotice(r.borrower_id, r.equipment?.name ?? 'Your item', r.equipment?.code ?? '')
      if (!error) { ok++; setSent(s => new Set(s).add(r.id)) }
    }
    setBusy(null)
    setNotice({ ok: ok > 0, text: ok ? `Sent ${ok} overdue notice${ok > 1 ? 's' : ''}.` : 'Could not send notices. Run the SQL policy step.' })
  }

  const equipmentRow = (i: Eq) => {
    const b = borrowerOf.get(i.id)
    return (
      <li key={i.id} className="bg-white/95 border border-stone-200 rounded-2xl shadow p-3 flex flex-wrap items-center gap-2">
        <span className="font-mono text-xs bg-stone-100 rounded px-2 py-1">{i.code}</span>
        <span className="font-semibold text-teal-900">{i.name}</span>
        <span className="text-xs text-stone-500">{i.categories?.name ?? ''}</span>
        <span className={`ml-auto rounded-full px-2 py-0.5 text-xs font-semibold capitalize ${chip(i.status)}`}>{i.status}</span>
        <div className="w-full text-xs text-stone-600">
          Condition: {i.condition} · For: {i.programs ?? 'All programs'}
          {b && <> · 👤 {b.profiles?.full_name} ({b.profiles?.program ?? '—'}) · due {fmtDue(b.due_at, b.due_date)}</>}
        </div>
      </li>)
  }

  const requestRow = (r: Req, showStatus = false) => (
    <li key={r.id} className="bg-white/95 border border-stone-200 rounded-2xl shadow p-3 flex flex-wrap items-center gap-2 text-sm">
      <span className="font-semibold text-teal-900">{r.equipment?.name} <span className="font-mono text-xs text-stone-500">({r.equipment?.code})</span></span>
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
      <div className="rounded-2xl bg-gradient-to-r from-sky-500 to-indigo-600 text-white p-5 flex flex-wrap items-center justify-between gap-2 shadow">
        <h1 className="text-2xl font-extrabold">{TITLES[kind] ?? 'List'}</h1>
        <Link to="/" className="bg-white text-indigo-700 rounded-full px-4 py-1.5 text-sm font-medium">← Back to Home</Link>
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
          <p className="text-sm text-stone-600 mr-auto">Items not handed back in time. Send a notice so the student returns them.</p>
          {overdue.length > 1 && (
            <button disabled={busy !== null} onClick={notifyAll} className="bg-rose-600 hover:bg-rose-700 disabled:opacity-60 text-white font-semibold rounded-lg px-4 py-2 text-sm">
              {busy === 'all' ? 'Sending…' : `Notify all (${overdue.length})`}
            </button>)}
        </div>
        <ul className="space-y-2">
          {overdue.map(r => (
            <li key={r.id} className="bg-white/95 border border-rose-200 rounded-2xl shadow p-3 flex flex-wrap items-center gap-2 text-sm">
              <span className="font-semibold text-teal-900">{r.equipment?.name} <span className="font-mono text-xs text-stone-500">({r.equipment?.code})</span></span>
              <span className="ml-auto rounded-full bg-rose-100 text-rose-700 px-2 py-0.5 text-xs font-bold">Late by {lateBy(r)}</span>
              <span className="w-full text-stone-600">👤 {r.profiles?.full_name}{r.profiles?.program ? ` · ${r.profiles.program}` : ''}{r.profiles?.year_section ? ` · ${r.profiles.year_section}` : ''}</span>
              <span className="text-xs text-stone-500 mr-auto">Was due {fmtDue(r.due_at, r.due_date)}</span>
              <button disabled={busy !== null} onClick={() => notify(r)}
                className={`rounded-lg px-4 py-2 text-sm font-semibold ${sent.has(r.id) ? 'bg-emerald-100 text-emerald-800' : 'bg-amber-400 hover:bg-amber-500 text-teal-900'} disabled:opacity-60`}>
                {busy === r.id ? 'Sending…' : sent.has(r.id) ? '✓ Notice sent (send again)' : '🔔 Send overdue notice'}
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