import { useState } from 'react'
import { supabase } from '../lib/supabase'
import { useLive } from '../live'

type S = { id: string; full_name: string; student_id: string | null; program: string | null; year_section: string | null; contact: string | null; approved: boolean }

export default function StudentApprovals() {
  const [list, setList] = useState<S[]>([])
  const [err, setErr] = useState('')
  const [busy, setBusy] = useState('')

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
  const pending = list.filter(s => !s.approved)
  const approved = list.filter(s => s.approved)
  const info = (s: S) => [s.student_id, s.program, s.year_section, s.contact].filter(Boolean).join(' · ')

  return (
    <div className="flex flex-col gap-4 md:h-[calc(100dvh-11rem)]">
      <div className="rounded-2xl bg-gradient-to-r from-sky-500 to-indigo-600 text-white p-5 shadow">
        <h1 className="text-2xl font-extrabold">Student approvals</h1>
      </div>
      {err && <p className="bg-red-50 text-red-700 rounded-lg px-3 py-2 text-sm">{err}</p>}

      <div className="flex-1 min-h-0 grid md:grid-cols-2 gap-4">
        <section className="bg-white/90 rounded-2xl shadow p-4 flex flex-col min-h-0 max-h-[60vh] md:max-h-none">
          <div className="flex items-center gap-2 mb-3">
            <h2 className="font-bold text-teal-900 mr-auto">Waiting for approval</h2>
            <span className={`rounded-full px-2.5 py-0.5 text-xs font-bold ${pending.length ? 'bg-rose-500 text-white' : 'bg-stone-100 text-stone-600'}`}>{pending.length}</span>
          </div>
          {pending.length === 0
            ? <p className="text-sm text-stone-500">No students are waiting for approval.</p>
            : <ul className="flex-1 overflow-y-auto divide-y text-sm pr-1">{pending.map(s => (
                <li key={s.id} className="py-3 flex flex-wrap items-center gap-2">
                  <div className="min-w-0 mr-auto">
                    <p className="font-semibold">{s.full_name}</p>
                    <p className="text-xs text-stone-600">{info(s)}</p>
                  </div>
                  <button disabled={busy === s.id} onClick={() => setApproved(s.id, true)}
                    className="bg-emerald-600 hover:bg-emerald-700 disabled:opacity-60 text-white font-semibold rounded-lg px-4 py-1.5">
                    {busy === s.id ? 'Saving…' : 'Approve'}
                  </button>
                </li>))}</ul>}
        </section>

        <section className="bg-white/90 rounded-2xl shadow p-4 flex flex-col min-h-0 max-h-[60vh] md:max-h-none">
          <div className="flex items-center gap-2 mb-3">
            <h2 className="font-bold text-teal-900 mr-auto">Approved students (history)</h2>
            <span className="rounded-full px-2.5 py-0.5 text-xs font-bold bg-emerald-100 text-emerald-700">{approved.length}</span>
          </div>
          {approved.length === 0
            ? <p className="text-sm text-stone-500">No approved students yet.</p>
            : <ul className="flex-1 overflow-y-auto divide-y text-sm pr-1">{approved.map(s => (
                <li key={s.id} className="py-3 flex flex-wrap items-center gap-2">
                  <div className="min-w-0 mr-auto">
                    <p className="font-semibold">{s.full_name}</p>
                    <p className="text-xs text-stone-600">{info(s)}</p>
                  </div>
                  <button disabled={busy === s.id} onClick={() => setApproved(s.id, false)}
                    className="text-rose-700 underline disabled:opacity-60">Revoke</button>
                </li>))}</ul>}
        </section>
      </div>
    </div>)
}