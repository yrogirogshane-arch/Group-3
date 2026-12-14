import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { supabase } from '../lib/supabase'
import { useAuth } from '../auth'
import { useLive } from '../live'
import { BorrowRequest, Equipment, fmtDue, isOverdue } from '../types'

const greeting = () => { const h = new Date().getHours(); return h < 12 ? 'Good morning' : h < 18 ? 'Good afternoon' : 'Good evening' }

export default function Dashboard() {
  const { profile } = useAuth()
  const [eq, setEq] = useState<Equipment[]>([])
  const [reqs, setReqs] = useState<BorrowRequest[]>([])
  const [, setTick] = useState(0)

  const load = async () => {
    const [e, r] = await Promise.all([
      supabase.from('equipment').select('*'),
      supabase.from('borrow_requests').select('*, equipment(name,code), profiles(full_name,student_id)'),
    ])
    setEq(e.data ?? [])
    setReqs((r.data as BorrowRequest[]) ?? [])
  }
  useLive(load, ['equipment', 'borrow_requests'])
  useEffect(() => { const t = setInterval(() => setTick(n => n + 1), 20000); return () => clearInterval(t) }, [])

  const overdue = reqs.filter(isOverdue)
  const stat = (label: string, n: number, cls: string, to: string) => (
    <Link to={to} className={`block rounded-2xl p-5 shadow-sm hover:shadow-lg hover:-translate-y-0.5 transition ${cls}`}>
      <div className="text-4xl font-extrabold">{n}</div><div className="text-sm font-medium mt-1">{label} →</div>
    </Link>)
  return (
    <div className="space-y-6">
      <section className="rounded-2xl bg-gradient-to-r from-amber-300 to-rose-300 p-6 shadow-sm">
        <h1 className="text-3xl font-extrabold text-teal-900">{greeting()}, {profile?.full_name.split(' ')[0]}! 👋</h1>
        <p className="text-teal-900/80 mt-1">Ready to borrow something? Tap a card below, or use the buttons at the bottom.</p>
      </section>
      <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
        {stat('Available items', eq.filter(e => e.status === 'available').length, 'bg-emerald-200 text-emerald-900', '/list/available')}
        {stat('Currently borrowed', reqs.filter(r => r.status === 'borrowed').length, 'bg-sky-200 text-sky-900', '/list/borrowed')}
        {stat('Overdue', overdue.length, overdue.length ? 'bg-rose-300 text-rose-900' : 'bg-rose-100 text-rose-900', '/list/overdue')}
        {stat('My pending requests', reqs.filter(r => r.status === 'pending').length, 'bg-amber-200 text-amber-900', '/list/pending')}
      </div>
      {overdue.length > 0 && (
        <section className="border-2 border-rose-300 bg-rose-50 rounded-2xl p-4">
          <h2 className="font-semibold text-rose-800 mb-2">You have overdue items. Please return them.</h2>
          <ul className="text-sm space-y-1">
            {overdue.map(r => <li key={r.id}>{r.equipment?.name} was due {fmtDue(r.due_at, r.due_date)}</li>)}
          </ul>
        </section>)}
    </div>)
}