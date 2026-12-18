import { useEffect, useMemo, useState } from 'react'
import { supabase } from '../lib/supabase'
import { useAuth } from '../auth'
import { useLive } from '../live'
import { fmtDue, isLate } from '../types'
import { inScope, isReturnReq, lateBy, sendOverdueNotice } from '../monitor'

type Req = {
  id: number; status: string; due_date: string; due_at: string | null
  date_requested: string; date_borrowed?: string | null; date_returned?: string | null
  borrower_id: string; equipment_id: number
  equipment?: { id: number; name: string; code: string; programs?: string | null; category_id?: number | null; status?: string | null } | null
  profiles?: { full_name: string; program?: string | null; student_id?: string | null; year_section?: string | null; contact?: string | null } | null
}
type Cat = { id: number; borrow_minutes?: number | null; borrow_seconds?: number | null }

const when = (iso?: string | null) => iso ? new Date(iso).toLocaleString([], { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' }) : '—'
const dueText = (r: Req) => (r.due_at || r.due_date) ? fmtDue(r.due_at, r.due_date) : '—'
const pad = (n: number) => String(n).padStart(2, '0')

type Kind = 'approve' | 'decline' | 'release' | 'returned'

export default function AdminRequests() {
  const { profile } = useAuth()
  const myProg = profile?.program ?? ''
  const [reqs, setReqs] = useState<Req[]>([])
  const [cats, setCats] = useState<Cat[]>([])
  const [loading, setLoading] = useState(true)
  const [err, setErr] = useState('')
  const [busy, setBusy] = useState<number | null>(null)
  const [notice, setNotice] = useState<{ ok: boolean; text: string } | null>(null)
  const [tick, setTick] = useState(0)

  const load = async () => {
    const [r, c] = await Promise.all([
      supabase.from('borrow_requests')
        .select('*, equipment(id,name,code,programs,category_id,status), profiles(full_name,program,student_id,year_section,contact)')
        .order('date_requested', { ascending: false }),
      supabase.from('categories').select('id,borrow_minutes,borrow_seconds'),
    ])
    if (r.error) setErr(r.error.message); else { setErr(''); setReqs((r.data ?? []) as unknown as Req[]) }
    if (!c.error) setCats((c.data ?? []) as Cat[])
    setLoading(false)
  }
  useLive(load, ['borrow_requests', 'equipment'], [], 4000)
  useEffect(() => { const t = setInterval(() => setTick(n => n + 1), 20000); return () => clearInterval(t) }, [])

  const mine = useMemo(() => reqs.filter(r => inScope(r.equipment?.programs, myProg)), [reqs, myProg])
  const returnReq = mine.filter(r => isReturnReq(r.status))
  const pending = mine.filter(r => r.status === 'pending')
  const approved = mine.filter(r => r.status === 'approved')
  const out = mine.filter(r => r.status === 'borrowed')
  const history = mine.filter(r => r.status === 'returned' || r.status === 'rejected').slice(0, 40)
  const late = (r: Req) => isLate(r.status, r.due_at, r.due_date)
  void tick

  // Notices to the student are sent by the database trigger (trg_notify_requests),
  // so this function only updates the data.
  const run = async (r: Req, kind: Kind) => {
    setBusy(r.id); setNotice(null)
    const name = r.equipment?.name ?? 'your item'
    const who = r.profiles?.full_name ?? 'the student'
    let error: string | null = null
    let ok = ''
    if (kind === 'approve') {
      error = (await supabase.from('borrow_requests').update({ status: 'approved' }).eq('id', r.id)).error?.message ?? null
      if (!error) ok = `Approved ${name} for ${who}.`
    } else if (kind === 'decline') {
      error = (await supabase.from('borrow_requests').update({ status: 'rejected' }).eq('id', r.id)).error?.message ?? null
      if (!error) ok = `Declined ${name} for ${who}.`
    } else if (kind === 'release') {
      const cat = cats.find(c => c.id === r.equipment?.category_id)
      const secs = cat?.borrow_seconds ?? (cat?.borrow_minutes ?? 60) * 60
      const now = new Date(); const due = new Date(now.getTime() + secs * 1000)
      const dueDate = `${due.getFullYear()}-${pad(due.getMonth() + 1)}-${pad(due.getDate())}`
      error = (await supabase.from('borrow_requests').update({
        status: 'borrowed', date_borrowed: now.toISOString(), due_at: due.toISOString(), due_date: dueDate,
      }).eq('id', r.id)).error?.message ?? null
      if (!error) {
        await supabase.from('equipment').update({ status: 'borrowed' }).eq('id', r.equipment_id)
        ok = `Released ${name} to ${who}.`
      }
    } else {
      error = (await supabase.from('borrow_requests').update({ status: 'returned', date_returned: new Date().toISOString() }).eq('id', r.id)).error?.message ?? null
      if (!error) {
        await supabase.from('equipment').update({ status: 'available' }).eq('id', r.equipment_id)
        ok = `${name} marked as returned by ${who}.`
      }
    }
    setBusy(null)
    setNotice(error ? { ok: false, text: error } : { ok: true, text: ok })
    load()
  }

  const remind = async (r: Req) => {
    setBusy(r.id)
    const { error } = await sendOverdueNotice(r.borrower_id, r.equipment?.name ?? 'Your item', r.equipment?.code ?? '')
    setBusy(null)
    setNotice(error ? { ok: false, text: error.message } : { ok: true, text: `Overdue notice sent to ${r.profiles?.full_name ?? 'the student'}.` })
  }

  // Marks the item as missing (first time only) and sends the student ONE notice.
  // Pressing it again just re-sends the notice. "Item returned" later puts the item back as available.
  const reportMissing = async (r: Req) => {
    const already = r.equipment?.status === 'missing'
    const name = r.equipment?.name ?? 'The item'
    const who = r.profiles?.full_name ?? 'the student'
    if (!already && !confirm(`Mark ${name} as missing and notify ${who}?`)) return
    setBusy(r.id); setNotice(null)
    let error: string | null = null
    if (!already) {
      error = (await supabase.from('equipment').update({ status: 'missing' }).eq('id', r.equipment_id)).error?.message ?? null
    }
    if (!error) {
      error = (await supabase.from('notifications').insert({
        user_id: r.borrower_id,
        title: 'Item missing: please see the admin',
        body: `${name}${r.equipment?.code ? ` (${r.equipment.code})` : ''} that you borrowed is marked as missing and was not returned. Please return it or see the admin right away.`,
        link: '/requests',
      })).error?.message ?? null
    }
    setBusy(null)
    setNotice(error ? { ok: false, text: error } : { ok: true, text: `${name} marked as missing. Notice sent to ${who}.` })
    load()
  }

  const Who = ({ r }: { r: Req }) => (
    <p className="w-full text-xs text-stone-600 leading-relaxed">
      👤 <b className="text-stone-800">{r.profiles?.full_name ?? 'Unknown student'}</b>
      {r.profiles?.student_id ? ` · ID ${r.profiles.student_id}` : ''}
      {r.profiles?.program ? ` · ${r.profiles.program}` : ''}
      {r.profiles?.year_section ? ` · ${r.profiles.year_section}` : ''}
      {r.profiles?.contact ? ` · 📞 ${r.profiles.contact}` : ''}
    </p>)
  const btn = 'rounded-lg px-4 py-2 text-sm font-semibold disabled:opacity-60'
  const row = (r: Req, tag: string, tagCls: string, detail: string, actions: React.ReactNode) => (
    <li key={r.id} className="bg-white/95 border border-stone-200 rounded-2xl shadow p-3 flex flex-wrap items-center gap-2">
      <span className="font-semibold text-teal-900">{r.equipment?.name} <span className="font-mono text-xs text-stone-500">({r.equipment?.code})</span></span>
      <span className={`ml-auto rounded-full px-2 py-0.5 text-xs font-semibold ${tagCls}`}>{tag}</span>
      <Who r={r} />
      <p className="w-full text-xs text-stone-500">{detail}</p>
      {actions && <div className="w-full flex flex-wrap gap-2 pt-1">{actions}</div>}
    </li>)
  const section = (title: string, list: Req[], render: (r: Req) => React.ReactNode) => list.length > 0 && (
    <section className="space-y-2">
      <h2 className="font-bold text-teal-900">{title} ({list.length})</h2>
      <ul className="space-y-2">{list.map(render)}</ul>
    </section>)

  if (loading) return <p className="p-4">Loading…</p>
  const nothing = !returnReq.length && !pending.length && !approved.length && !out.length
  return (
    <div className="space-y-5">
      <div className="rounded-2xl bg-gradient-to-r from-sky-500 to-indigo-600 text-white p-5 shadow">
        <h1 className="text-2xl font-extrabold">Requests &amp; returns</h1>
        <p className="text-sm text-white/90">Every action you tap here sends a notice to the student.</p>
      </div>
      {err && <p className="bg-red-50 text-red-700 rounded-lg px-3 py-2 text-sm">{err}</p>}
      {notice && <p className={`text-sm rounded-lg px-3 py-2 ${notice.ok ? 'bg-emerald-50 text-emerald-800' : 'bg-red-50 text-red-700'}`}>{notice.text}</p>}
      {nothing && <p className="text-stone-500 text-sm">Nothing to do right now. 🎉</p>}

      {section('Return requested: confirm when you have the item', returnReq, r => row(r, 'Return requested', 'bg-orange-100 text-orange-800',
        `Due ${dueText(r)}${late(r) ? ` · late by ${lateBy(r.due_at, r.due_date)}` : ''}`,
        <button disabled={busy === r.id} onClick={() => run(r, 'returned')} className={`${btn} bg-emerald-600 hover:bg-emerald-700 text-white`}>✅ Item returned</button>))}

      {section('Pending requests', pending, r => row(r, 'Pending', 'bg-amber-100 text-amber-800',
        `Requested ${when(r.date_requested)}`,
        <>
          <button disabled={busy === r.id} onClick={() => run(r, 'approve')} className={`${btn} bg-emerald-600 hover:bg-emerald-700 text-white`}>Approve</button>
          <button disabled={busy === r.id} onClick={() => run(r, 'decline')} className={`${btn} bg-rose-100 hover:bg-rose-200 text-rose-700`}>Decline</button>
        </>))}

      {section('Approved: waiting for the student to get the item', approved, r => row(r, 'Approved', 'bg-sky-100 text-sky-800',
        `Requested ${when(r.date_requested)}`,
        <button disabled={busy === r.id} onClick={() => run(r, 'release')} className={`${btn} bg-amber-400 hover:bg-amber-500 text-teal-900`}>📦 Release item (starts the timer)</button>))}

      {section('Borrowed now', out, r => {
        const missing = r.equipment?.status === 'missing'
        return row(r,
          missing ? 'MISSING' : late(r) ? `Late by ${lateBy(r.due_at, r.due_date)}` : 'Borrowed',
          missing ? 'bg-rose-600 text-white' : late(r) ? 'bg-rose-100 text-rose-700' : 'bg-indigo-100 text-indigo-800',
          `Borrowed ${when(r.date_borrowed)} · due ${dueText(r)}${missing ? ' · marked as missing' : ''}`,
          <>
            <button disabled={busy === r.id} onClick={() => run(r, 'returned')} className={`${btn} bg-emerald-600 hover:bg-emerald-700 text-white`}>{missing ? '✅ Found & returned' : '✅ Item returned'}</button>
            {late(r) && !missing && <button disabled={busy === r.id} onClick={() => remind(r)} className={`${btn} bg-amber-400 hover:bg-amber-500 text-teal-900`}>🔔 Send overdue notice</button>}
            <button disabled={busy === r.id} onClick={() => reportMissing(r)} className={`${btn} bg-rose-600 hover:bg-rose-700 text-white`}>{missing ? '🔔 Resend missing notice' : '⚠️ Item missing: notify student'}</button>
          </>)
      })}

      <section className="space-y-2">
        <h2 className="font-bold text-teal-900">History ({history.length})</h2>
        <ul className="space-y-2">
          {history.map(r => row(r, r.status === 'returned' ? 'Returned' : 'Declined', r.status === 'returned' ? 'bg-stone-200 text-stone-700' : 'bg-rose-100 text-rose-700',
            r.status === 'returned' ? `Borrowed ${when(r.date_borrowed)} · returned ${when(r.date_returned)}` : `Requested ${when(r.date_requested)}`, null))}
          {history.length === 0 && <li className="text-stone-500 text-sm">No history yet.</li>}
        </ul>
      </section>
    </div>)
}