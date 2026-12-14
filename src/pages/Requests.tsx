import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { supabase } from '../lib/supabase'
import { useAuth } from '../auth'
import { BorrowRequest, fmtDue, isOverdue } from '../types'

const DUE_DAYS = 3 // how many days a student may keep an item

const CHIP: Record<string, string> = {
  pending: 'bg-amber-100 text-amber-800', approved: 'bg-sky-100 text-sky-800', borrowed: 'bg-indigo-100 text-indigo-800',
  return_requested: 'bg-orange-100 text-orange-800',
  returned: 'bg-emerald-100 text-emerald-800', rejected: 'bg-stone-200 text-stone-700', overdue: 'bg-rose-100 text-rose-700',
}
const primary = 'bg-teal-700 hover:bg-teal-800 text-white rounded-lg px-4 py-2 text-sm font-semibold'
const danger = 'bg-rose-600 hover:bg-rose-700 text-white rounded-lg px-4 py-2 text-sm font-semibold'

export default function Requests() {
  const { profile } = useAuth()
  const staff = profile?.role !== 'student'
  const [rows, setRows] = useState<BorrowRequest[]>([])
  const [cond, setCond] = useState<Record<number, string>>({})
  const [, setTick] = useState(0)

  const load = async () => {
    const { data } = await supabase.from('borrow_requests').select('*, equipment(name,code), profiles(full_name,student_id)').order('date_requested', { ascending: false })
    setRows((data as BorrowRequest[]) ?? [])
  }
  useEffect(() => {
    load()
    const channel = supabase
      .channel('requests-live-' + Math.random().toString(36).slice(2))
      .on('postgres_changes', { event: '*', schema: 'public', table: 'borrow_requests' }, () => { load() })
      .subscribe()
    const refresh = setInterval(load, 10000)
    const clock = setInterval(() => setTick(t => t + 1), 20000)
    return () => { supabase.removeChannel(channel); clearInterval(refresh); clearInterval(clock) }
  }, [])

  const setStatus = async (r: BorrowRequest, status: string) => {
    if (status === 'borrowed') {
      await supabase.from('equipment').update({ status: 'borrowed' }).eq('id', r.equipment_id)
      const now = new Date()
      const due = new Date(now.getTime() + DUE_DAYS * 24 * 60 * 60 * 1000)
      await supabase.from('borrow_requests').update({
        status,
        date_borrowed: now.toISOString(),
        due_at: due.toISOString(),
        due_date: due.toISOString().slice(0, 10),
      }).eq('id', r.id)
    } else {
      await supabase.from('borrow_requests').update({ status }).eq('id', r.id)
    }
    load()
  }

  // student presses Return
  const requestReturn = async (r: BorrowRequest) => {
    const { error } = await supabase.from('borrow_requests').update({ status: 'return_requested' }).eq('id', r.id)
    if (error) alert('Could not send return request: ' + error.message)
    load()
  }

  // admin confirms the return
  const processReturn = async (r: BorrowRequest) => {
    const c = cond[r.id] ?? 'good'
    await supabase.from('borrow_requests').update({ status: 'returned', date_returned: new Date().toISOString(), return_condition: c }).eq('id', r.id)
    await supabase.from('equipment').update({ condition: c, status: c === 'missing' ? 'missing' : c === 'damaged' ? 'maintenance' : 'available' }).eq('id', r.equipment_id)
    if (c === 'damaged' || c === 'missing')
      await supabase.from('incident_reports').insert({ request_id: r.id, equipment_id: r.equipment_id, borrower_id: r.borrower_id, type: c, description: `Reported on return of ${r.equipment?.name}` })
    load()
  }

  const dueText = (r: BorrowRequest) =>
    r.status === 'pending' || r.status === 'approved' ? 'Set when the item is given to you' : r.status === 'rejected' ? '—' : fmtDue(r.due_at, r.due_date)
  const hint = (r: BorrowRequest) =>
    r.status === 'return_requested' ? 'Return sent. Bring the item to the admin to confirm.'
    : isOverdue(r) ? 'Overdue. Please return it to the admin now.'
    : r.status === 'pending' ? 'Waiting for the admin to approve.'
    : r.status === 'approved' ? 'Approved! Go to the equipment room to get your item.'
    : r.status === 'rejected' ? 'This request was declined.'
    : r.status === 'returned' ? 'Returned. Thank you!' : ''

  return (
    <div className="space-y-4">
      <div className="rounded-2xl bg-gradient-to-r from-sky-500 to-indigo-600 text-white p-5 flex flex-wrap items-center justify-between gap-2 shadow">
        <h1 className="text-2xl font-extrabold">{staff ? 'Requests & returns' : 'My requests'}</h1>
        <Link to="/" className="bg-white text-indigo-700 rounded-full px-4 py-1.5 text-sm font-medium">← Back to Home</Link>
      </div>
      <ul className="grid gap-3 lg:grid-cols-2">
        {rows.map(r => {
          const state = isOverdue(r) ? 'overdue' : r.status
          return (
            <li key={r.id} className={`rounded-2xl shadow border p-4 space-y-2 ${state === 'overdue' ? 'bg-red-50 border-red-200' : 'bg-white/95 border-stone-200'}`}>
              <div className="flex items-start gap-2">
                <p className="font-semibold text-teal-900 mr-auto">{r.equipment?.name}{staff && ` (${r.equipment?.code})`}</p>
                <span className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ${CHIP[state] ?? 'bg-stone-100'}`}>{state.replace('_', ' ')}</span>
              </div>
              {staff && <p className="text-sm text-stone-600">{r.profiles?.full_name} ({r.profiles?.student_id})</p>}
              <p className="text-sm text-stone-600">Due: {dueText(r)}</p>
              {!staff && hint(r) && <p className="text-sm text-stone-700">{hint(r)}</p>}

              {/* STUDENT: Return button */}
              {!staff && r.status === 'borrowed' && (
                <div className="pt-1">
                  <button className={primary} onClick={() => requestReturn(r)}>↩ Return this item</button>
                </div>)}

              {/* ADMIN buttons */}
              {staff && (
                <div className="flex flex-wrap items-center gap-2 pt-1">
                  {r.status === 'pending' && <><button className={primary} onClick={() => setStatus(r, 'approved')}>Approve</button><button className={danger} onClick={() => setStatus(r, 'rejected')}>Reject</button></>}
                  {r.status === 'approved' && <button className={primary} onClick={() => setStatus(r, 'borrowed')}>Release item</button>}
                  {r.status === 'return_requested' && <p className="w-full text-sm font-semibold text-orange-700">Student wants to return this item.</p>}
                  {(r.status === 'borrowed' || r.status === 'return_requested') && <>
                    <select className="border border-stone-300 rounded-lg px-2 py-2 text-sm" value={cond[r.id] ?? 'good'} onChange={e => setCond({ ...cond, [r.id]: e.target.value })}>
                      <option value="good">good</option><option value="fair">fair</option><option value="damaged">damaged</option><option value="missing">missing</option></select>
                    <button className={primary} onClick={() => processReturn(r)}>Mark returned</button></>}
                </div>)}
            </li>)
        })}
      </ul>
      {rows.length === 0 && <p className="text-stone-500 text-sm">No requests yet.</p>}
    </div>)
}