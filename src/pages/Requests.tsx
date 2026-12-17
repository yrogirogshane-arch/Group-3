import { useEffect, useState } from 'react'
import { supabase } from '../lib/supabase'
import { useAuth } from '../auth'
import { BorrowRequest, fmtDue, isOverdue } from '../types'

const CHIP: Record<string, string> = {
  pending: 'bg-amber-100 text-amber-800', approved: 'bg-sky-100 text-sky-800', borrowed: 'bg-indigo-100 text-indigo-800',
  return_requested: 'bg-orange-100 text-orange-800',
  returned: 'bg-emerald-100 text-emerald-800', rejected: 'bg-stone-200 text-stone-700', overdue: 'bg-rose-100 text-rose-700',
}
const when = (iso?: string | null) => iso ? new Date(iso).toLocaleString([], { month: 'short', day: 'numeric', year: 'numeric', hour: 'numeric', minute: '2-digit' }) : '—'

export default function Requests() {
  const { profile } = useAuth()
  const [rows, setRows] = useState<BorrowRequest[]>([])
  const [, setTick] = useState(0)

  const load = async () => {
    if (!profile) return
    const { data } = await supabase.from('borrow_requests').select('*, equipment(name)')
      .eq('borrower_id', profile.id).order('date_requested', { ascending: false })
    setRows((data as unknown as BorrowRequest[]) ?? [])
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
  }, [profile?.id])

  const requestReturn = async (r: BorrowRequest) => {
    const { error } = await supabase.from('borrow_requests').update({ status: 'return_requested' }).eq('id', r.id)
    if (error) alert('Could not send return request: ' + error.message)
    load()
  }

  const dueText = (r: BorrowRequest) =>
    r.status === 'pending' || r.status === 'approved' ? 'Set when the item is given to you' : r.status === 'rejected' ? '—' : fmtDue(r.due_at, r.due_date)
  const hint = (r: BorrowRequest) =>
    r.status === 'return_requested' ? 'Return sent. Bring the item to the admin to confirm.'
    : isOverdue(r) ? 'Overdue. Please return it to the admin now.'
    : r.status === 'pending' ? 'Waiting for the admin to approve.'
    : r.status === 'approved' ? 'Approved! Go to the equipment room to get your item.'
    : r.status === 'rejected' ? 'This request was declined.' : ''

  const current = rows.filter(r => r.status !== 'returned')
  const history = rows.filter(r => r.status === 'returned')

  return (
    <div className="space-y-4">
      <div className="rounded-2xl bg-gradient-to-r from-sky-500 to-indigo-600 text-white p-5 shadow">
        <h1 className="text-2xl font-extrabold">Requests and borrowed items</h1>
      </div>

      <ul className="grid gap-3 lg:grid-cols-2">
        {current.map(r => {
          const state = isOverdue(r) ? 'overdue' : r.status
          return (
            <li key={r.id} className={`rounded-2xl shadow border p-4 space-y-2 ${state === 'overdue' ? 'bg-red-50 border-red-200' : 'bg-white/95 border-stone-200'}`}>
              <div className="flex items-start gap-2">
                <p className="font-semibold text-teal-900 mr-auto">{r.equipment?.name}</p>
                <span className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ${CHIP[state] ?? 'bg-stone-100'}`}>{state.replace('_', ' ')}</span>
              </div>
              <p className="text-sm text-stone-600">Due: {dueText(r)}</p>
              {hint(r) && <p className="text-sm text-stone-700">{hint(r)}</p>}
              {r.status === 'borrowed' && (
                <button className="bg-teal-700 hover:bg-teal-800 text-white rounded-lg px-4 py-2 text-sm font-semibold" onClick={() => requestReturn(r)}>↩ Return this item</button>)}
            </li>)
        })}
      </ul>
      {current.length === 0 && <p className="text-stone-500 text-sm">No active requests.</p>}

      <section className="space-y-3">
        <h2 className="font-bold text-teal-900">🕘 Borrowing history ({history.length})</h2>
        <ul className="grid gap-3 lg:grid-cols-2">
          {history.map(r => (
            <li key={r.id} className="rounded-2xl shadow border border-stone-200 bg-white/95 p-4 space-y-1">
              <div className="flex items-start gap-2">
                <p className="font-semibold text-teal-900 mr-auto">{r.equipment?.name}</p>
                <span className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ${CHIP.returned}`}>returned</span>
              </div>
              <p className="text-sm text-stone-600">Borrowed: {when(r.date_borrowed)}</p>
              <p className="text-sm text-stone-600">Returned: {when(r.date_returned)}</p>
              {r.return_condition && <p className="text-sm text-stone-600">Condition: {r.return_condition}</p>}
            </li>))}
        </ul>
        {history.length === 0 && <p className="text-stone-500 text-sm">No returned items yet.</p>}
      </section>
    </div>)
}