import { useEffect, useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { supabase } from '../lib/supabase'
import { useAuth } from '../auth'
import { useLive } from '../live'
import { BorrowRequest, Equipment, fmtDue, isOverdue } from '../types'
import { canon, programKeys } from '../monitor'

const greeting = () => { const h = new Date().getHours(); return h < 12 ? 'Good morning' : h < 18 ? 'Good afternoon' : 'Good evening' }

// Countdown text that shows seconds when the time is short.
const left = (ms: number) => {
  const t = Math.max(0, Math.floor(Math.abs(ms) / 1000))
  const d = Math.floor(t / 86400), h = Math.floor((t % 86400) / 3600), m = Math.floor((t % 3600) / 60), s = t % 60
  return d ? `${d}d ${h}h` : h ? `${h}h ${m}m` : m ? `${m}m ${s}s` : `${s}s`
}

const tone = (ms: number) =>
  ms < 0 ? 'bg-gradient-to-r from-rose-600 to-red-500'
  : ms < 3600000 ? 'bg-gradient-to-r from-amber-500 to-orange-500'
  : 'bg-gradient-to-r from-emerald-600 to-teal-500'

const STEPS = [
  { icon: '🔍', title: 'Browse', text: 'Find the equipment you need', cls: 'from-sky-400 to-cyan-300' },
  { icon: '🛒', title: 'Add to cart', text: 'Send your request', cls: 'from-amber-400 to-yellow-300' },
  { icon: '📦', title: 'Pick up', text: 'Get it from the admin', cls: 'from-emerald-400 to-lime-300' },
  { icon: '↩️', title: 'Return on time', text: 'Tap return, then hand it in', cls: 'from-rose-400 to-orange-300' },
]

export default function Dashboard() {
  const { profile } = useAuth()
  const myProg = profile?.program ?? ''
  const [eq, setEq] = useState<Equipment[]>([])
  const [reqs, setReqs] = useState<BorrowRequest[]>([])
  const [open, setOpen] = useState(false)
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
  // ticks every second so the countdown is live
  useEffect(() => { const t = setInterval(() => setTick(n => n + 1), 1000); return () => clearInterval(t) }, [])

  const overdue = reqs.filter(isOverdue)

  const dueOf = (r: BorrowRequest) => {
    const a = r as any
    return a.due_at ? new Date(a.due_at) : a.due_date ? new Date(a.due_date + 'T23:59:59') : null
  }
  const borrowedNow = reqs
    .filter(r => r.status === 'borrowed' && dueOf(r))
    .sort((a, b) => dueOf(a)!.getTime() - dueOf(b)!.getTime())
  const next = borrowedNow[0]
  const nextMs = next ? dueOf(next)!.getTime() - Date.now() : 0

  const forYou = useMemo(() => {
    const m = new Map<string, number>()
    for (const e of eq) {
      if (e.status !== 'available') continue
      const keys = programKeys((e as any).programs)
      if (!(keys.includes('ALL') || (myProg && keys.includes(canon(myProg))))) continue
      m.set(e.name, (m.get(e.name) ?? 0) + 1)
    }
    return [...m.entries()].sort((a, b) => b[1] - a[1]).slice(0, 10)
  }, [eq, myProg])

  const stat = (label: string, n: number, cls: string, to: string) => (
    <Link to={to} className={`flex flex-col justify-center min-h-[6.5rem] sm:min-h-[7.5rem] rounded-2xl p-4 shadow-sm hover:shadow-lg hover:-translate-y-0.5 transition ${cls}`}>
      <div className="text-4xl sm:text-5xl font-extrabold leading-none">{n}</div>
      <div className="text-sm sm:text-base font-semibold mt-1.5">{label} →</div>
    </Link>)

  return (
    <div className="space-y-5">
      <section className="rounded-2xl bg-gradient-to-r from-amber-300 to-rose-300 p-6 shadow-sm">
        <h1 className="text-3xl font-extrabold text-teal-900">{greeting()}, {profile?.full_name.split(' ')[0]}! <span className="inline-block animate-bounce">👋</span></h1>
        <p className="text-teal-900/80 mt-1">Ready to borrow something? Tap a card below, or use the buttons at the bottom.</p>
      </section>

      {next && (
        <section className="space-y-2">
          {/* Tap the capsule to see every borrowed item and its time left */}
          <div
            role="button" tabIndex={0} aria-expanded={open}
            onClick={() => setOpen(o => !o)}
            onKeyDown={e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); setOpen(o => !o) } }}
            className={`cursor-pointer select-none rounded-2xl p-4 sm:p-5 shadow flex flex-wrap items-center gap-3 text-white hover:brightness-110 transition ${tone(nextMs)} ${nextMs < 0 ? 'animate-pulse' : ''}`}>
            <span className="text-4xl">{nextMs < 0 ? '⏰' : '⏳'}</span>
            <div className="mr-auto">
              <p className="text-xs uppercase tracking-wide opacity-90">{nextMs < 0 ? 'Overdue, return it now' : 'Next return'}</p>
              <p className="text-lg font-extrabold leading-tight">{next.equipment?.name}</p>
              <p className="text-xs opacity-90">Due {fmtDue((next as any).due_at, (next as any).due_date)}</p>
            </div>
            <div className="text-right">
              <p className="text-3xl font-extrabold leading-none">{left(nextMs)}</p>
              <p className="text-xs opacity-90">{nextMs < 0 ? 'late' : 'left'}</p>
            </div>
            <p className="w-full text-xs opacity-90 text-center">
              {open ? '▲ Hide' : `▼ Tap to see ${borrowedNow.length > 1 ? `all ${borrowedNow.length} borrowed items` : 'the time left'}`}
            </p>
          </div>

          {open && (
            <div className="bg-white/95 rounded-2xl shadow border border-stone-200 p-3 space-y-2">
              <p className="font-bold text-teal-900 text-sm">Time left for your borrowed items</p>
              <ul className="space-y-2">
                {borrowedNow.map(r => {
                  const ms = dueOf(r)!.getTime() - Date.now()
                  return (
                    <li key={r.id} className={`rounded-xl text-white px-3 py-2 flex items-center gap-3 ${tone(ms)}`}>
                      <div className="mr-auto min-w-0">
                        <p className="font-bold truncate">{r.equipment?.name}</p>
                        <p className="text-xs opacity-90">Due {fmtDue((r as any).due_at, (r as any).due_date)}</p>
                      </div>
                      <div className="text-right shrink-0">
                        <p className="text-xl font-extrabold leading-none">{left(ms)}</p>
                        <p className="text-xs opacity-90">{ms < 0 ? 'late' : 'left'}</p>
                      </div>
                    </li>)
                })}
              </ul>
              <Link to="/requests" className="block text-center text-sm underline text-teal-800">Go to my requests →</Link>
            </div>)}
        </section>)}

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

      <section>
        <h2 className="font-bold text-teal-900 mb-2">✨ How to borrow</h2>
        <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
          {STEPS.map((s, i) => (
            <div key={s.title} className={`rounded-2xl bg-gradient-to-br ${s.cls} p-3 shadow-sm text-teal-950`}>
              <div className="flex items-center gap-2">
                <span className="text-2xl">{s.icon}</span>
                <span className="ml-auto text-xs font-extrabold bg-white/60 rounded-full w-6 h-6 grid place-items-center">{i + 1}</span>
              </div>
              <p className="font-extrabold mt-1">{s.title}</p>
              <p className="text-xs leading-snug">{s.text}</p>
            </div>))}
        </div>
      </section>

      {forYou.length > 0 && (
        <section>
          <div className="flex items-center mb-2">
            <h2 className="font-bold text-teal-900 mr-auto">🎯 Available for you</h2>
            <Link to="/equipment" className="text-sm underline text-teal-800">See all →</Link>
          </div>
          <div className="flex gap-2 overflow-x-auto pb-2">
            {forYou.map(([name, n]) => (
              <Link key={name} to="/equipment" className="shrink-0 rounded-full bg-white border-2 border-amber-300 hover:bg-amber-50 shadow-sm px-4 py-2 text-sm font-semibold text-teal-900">
                {name} <span className="ml-1 rounded-full bg-emerald-100 text-emerald-700 text-xs font-bold px-2 py-0.5">{n}</span>
              </Link>))}
          </div>
        </section>)}
    </div>)
}