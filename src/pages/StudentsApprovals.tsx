import { useState } from 'react'
import { Link } from 'react-router-dom'
import { supabase } from '../lib/supabase'
import { useLive } from '../live'

type S = { id: string; full_name: string; student_id: string | null; program: string | null; year_section: string | null; contact: string | null; approved: boolean }

export default function StudentApprovals() {
  const [list, setList] = useState<S[]>([])
  const [err, setErr] = useState('')
  const [busy, setBusy] = useState('')
  const [q, setQ] = useState('')
  const [showAll, setShowAll] = useState(false)

  const load = async () => {
    const { data, error } = await supabase.from('profiles').select('*').eq('role', 'student').order('created_at', { ascending: false })
    if (error) setErr(error.message); else { setErr(''); setList((data ?? []) as S[]) }
  }
  useLive(load, ['profiles'], [], 5000)

  const setApproved = async (id: string, approved: boolean) => {
    setBusy(id)
    const { error } = await supabase.from('profiles').update({ approved }).eq('id', id)
    setErr(error ? error.message : '')
    await load(); setBusy('')
  }
  const match = (s: S) => `${s.full_name} ${s.student_id} ${s.program}`.toLowerCase().includes(q.toLowerCase())
  const pending = list.filter(s => !s.approved && match(s))
  const approved = list.filter(s => s.approved && match(s))
  const info = (s: S) => [s.student_id, s.program, s.year_section, s.contact].filter(Boolean).join(' · ')

  return (
    <div className="space-y-4">
      <div className="rounded-2xl bg-gradient-to-r from-sky-500 to-indigo-600 text-white p-5 flex flex-wrap items-center justify-between gap-2 shadow">
        <h1 className="text-2xl font-extrabold">Student approvals</h1>
        <Link to="/" className="bg-white text-indigo-700 rounded-full px-4 py-1.5 text-sm font-medium">← Back to Home</Link>
      </div>
      <div className="flex flex-wrap items-center gap-3">
        <input className="border border-stone-300 rounded-lg px-3 py-2 bg-white" placeholder="Search student…" value={q} onChange={e => setQ(e.target.value)} />
        <button className="text-sm underline text-teal-800" onClick={() => setShowAll(!showAll)}>
          {showAll ? 'Hide approved students' : `Show approved students (${list.filter(s => s.approved).length})`}
        </button>
      </div>
      {err && <p className="bg-red-50 text-red-700 rounded-lg px-3 py-2 text-sm">{err}</p>}
      <section className="bg-white/90 rounded-2xl shadow p-4">
        <h2 className="font-bold text-teal-900 mb-2">Waiting for approval ({pending.length})</h2>
        {pending.length === 0
          ? <p className="text-sm text-stone-500">No students are waiting for approval.</p>
          : <ul className="divide-y text-sm">{pending.map(s => (
              <li key={s.id} className="py-2 flex flex-wrap items-center gap-2">
                <span className="font-medium">{s.full_name}</span>
                <span className="text-stone-600">{info(s)}</span>
                <button disabled={busy === s.id} onClick={() => setApproved(s.id, true)}
                  className="ml-auto bg-emerald-600 hover:bg-emerald-700 disabled:opacity-60 text-white font-semibold rounded-lg px-4 py-1.5">
                  {busy === s.id ? 'Saving…' : 'Approve'}
                </button>
              </li>))}</ul>}
      </section>
      {showAll && (
        <section className="bg-white/90 rounded-2xl shadow p-4">
          <h2 className="font-bold text-teal-900 mb-2">Approved students ({approved.length})</h2>
          <ul className="divide-y text-sm">{approved.map(s => (
            <li key={s.id} className="py-2 flex flex-wrap items-center gap-2">
              <span className="font-medium">{s.full_name}</span>
              <span className="text-stone-600">{info(s)}</span>
              <button disabled={busy === s.id} onClick={() => setApproved(s.id, false)} className="ml-auto text-rose-700 underline disabled:opacity-60">Revoke</button>
            </li>))}</ul>
        </section>)}
    </div>)
}