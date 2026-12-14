import { useEffect, useState } from 'react'
import { supabase } from '../lib/supabase'
import { fmtDue, isLate } from '../types'

type Row = { id: number; status: string; due_date: string; due_at: string | null; date_borrowed: string | null; date_returned: string | null; return_condition: string | null
  equipment?: { name: string; code: string } | null; profiles?: { full_name: string; student_id: string | null; program: string | null } | null }
type Unit = { id: number; code: string; name: string; programs?: string | null; categories?: { name: string } | null }
type Tab = 'borrowed' | 'returned' | 'available'

export default function ActivityTabs() {
  const [tab, setTab] = useState<Tab>('borrowed')
  const [rows, setRows] = useState<Row[]>([])
  const [units, setUnits] = useState<Unit[]>([])
  const [q, setQ] = useState('')
  const [err, setErr] = useState('')
  const [, setTick] = useState(0)

  const load = async () => {
    const [r, u] = await Promise.all([
      supabase.from('borrow_requests').select('*, equipment(name,code), profiles(full_name,student_id,program)')
        .in('status', ['borrowed', 'returned']).order('date_requested', { ascending: false }),
      supabase.from('equipment').select('id,code,name,programs,categories(name)').eq('status', 'available').order('code').range(0, 1999),
    ])
    setErr(r.error?.message ?? u.error?.message ?? '')
    if (!r.error) setRows((r.data ?? []) as unknown as Row[])
    if (!u.error) setUnits((u.data ?? []) as unknown as Unit[])
  }

  useEffect(() => {
    load()
    const channel = supabase
      .channel('activity-live-' + Math.random().toString(36).slice(2))
      .on('postgres_changes', { event: '*', schema: 'public', table: 'borrow_requests' }, () => { load() })
      .on('postgres_changes', { event: '*', schema: 'public', table: 'equipment' }, () => { load() })
      .subscribe()
    const refresh = setInterval(load, 10000)
    const clock = setInterval(() => setTick(t => t + 1), 20000)
    return () => { supabase.removeChannel(channel); clearInterval(refresh); clearInterval(clock) }
  }, [])

  const has = (s: string) => s.toLowerCase().includes(q.toLowerCase())
  const rowText = (r: Row) => `${r.equipment?.name} ${r.equipment?.code} ${r.profiles?.full_name} ${r.profiles?.student_id}`
  const borrowed = rows.filter(r => r.status === 'borrowed' && has(rowText(r)))
  const returned = rows.filter(r => r.status === 'returned' && has(rowText(r)))
  const available = units.filter(u => has(`${u.name} ${u.code}`))

  const tabBtn = (t: Tab, label: string, n: number) => (
    <button onClick={() => setTab(t)} className={`px-4 py-2 rounded-full text-sm font-semibold ${tab === t ? 'bg-teal-700 text-white' : 'bg-stone-100 hover:bg-stone-200'}`}>{label} ({n})</button>
  )
  const who = (r: Row) => <>{r.profiles?.full_name}<span className="text-xs text-stone-500 block">{[r.profiles?.student_id, r.profiles?.program].filter(Boolean).join(' · ')}</span></>

  return (
    <section className="bg-white/90 rounded-2xl shadow p-4">
      <div className="flex flex-wrap items-center gap-2 mb-3">
        {tabBtn('borrowed', 'Borrowed', rows.filter(r => r.status === 'borrowed').length)}
        {tabBtn('returned', 'Returned', rows.filter(r => r.status === 'returned').length)}
        {tabBtn('available', 'Available', units.length)}
        <input className="ml-auto border border-stone-300 rounded-lg px-3 py-2 bg-white" placeholder="Search item, code or student…" value={q} onChange={e => setQ(e.target.value)} />
      </div>
      {err && <p className="bg-red-50 text-red-700 rounded-lg px-3 py-2 text-sm mb-2">{err}</p>}
      <div className="overflow-x-auto">
        <table className="w-full text-sm">
          {tab === 'borrowed' && <>
            <thead><tr className="text-left text-stone-500 border-b"><th className="py-2">Item</th><th>Borrower</th><th>Borrowed on</th><th>Due</th></tr></thead>
            <tbody>{borrowed.map(r => (
              <tr key={r.id} className="border-b last:border-0">
                <td className="py-2 font-medium">{r.equipment?.name} <span className="font-mono text-xs text-stone-500">{r.equipment?.code}</span></td>
                <td>{who(r)}</td><td>{r.date_borrowed ? new Date(r.date_borrowed).toLocaleString([], { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' }) : '—'}</td>
                <td>{fmtDue(r.due_at, r.due_date)} {isLate(r.status, r.due_at, r.due_date) && <span className="ml-1 bg-rose-100 text-rose-700 rounded-full px-2 py-0.5 text-xs font-semibold">Overdue</span>}</td>
              </tr>))}
              {borrowed.length === 0 && <tr><td colSpan={4} className="py-6 text-center text-stone-500">No borrowed items.</td></tr>}</tbody></>}
          {tab === 'returned' && <>
            <thead><tr className="text-left text-stone-500 border-b"><th className="py-2">Item</th><th>Borrower</th><th>Returned on</th><th>Condition</th></tr></thead>
            <tbody>{returned.map(r => (
              <tr key={r.id} className="border-b last:border-0">
                <td className="py-2 font-medium">{r.equipment?.name} <span className="font-mono text-xs text-stone-500">{r.equipment?.code}</span></td>
                <td>{who(r)}</td><td>{r.date_returned?.slice(0, 10) ?? '—'}</td><td>{r.return_condition ?? '—'}</td>
              </tr>))}
              {returned.length === 0 && <tr><td colSpan={4} className="py-6 text-center text-stone-500">No returned items yet.</td></tr>}</tbody></>}
          {tab === 'available' && <>
            <thead><tr className="text-left text-stone-500 border-b"><th className="py-2">Code</th><th>Item</th><th>Category</th><th>For programs</th></tr></thead>
            <tbody>{available.slice(0, 100).map(u => (
              <tr key={u.id} className="border-b last:border-0">
                <td className="py-2 font-mono text-xs">{u.code}</td><td className="font-medium">{u.name}</td>
                <td className="text-stone-600">{u.categories?.name ?? '—'}</td><td className="text-stone-600">{u.programs ?? 'All programs'}</td>
              </tr>))}
              {available.length === 0 && <tr><td colSpan={4} className="py-6 text-center text-stone-500">No available items match.</td></tr>}</tbody></>}
        </table>
      </div>
      {tab === 'available' && available.length > 100 && <p className="text-xs text-stone-500 mt-2">Showing the first 100 of {available.length}. Use the search box to narrow it down.</p>}
    </section>
  )
}