import { useEffect, useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { supabase } from '../lib/supabase'
import { useLive } from '../live'
import { useAuth } from '../auth'
import { fmtDue, isLate, minutesLabel } from '../types'
import { ALL, PROGRAM_LIST, canon, groupsFor, inGroup, inScope, isReturnReq, labelOf, lateBy, sendItemNotice, sendOverdueNotice } from '../monitor'

const TIMES = [10, 30, 60, 120, 240, 480, 1440, 4320, 10080]
type Item = { id: number; code: string; name: string; condition: string; status: string; programs?: string | null; categories?: { name: string } | null }
type Cat = { id: number; name: string; borrow_minutes?: number }
type Borrow = {
  id: number; equipment_id: number; borrower_id: string; status: string; due_date: string; due_at: string | null; date_borrowed: string | null
  equipment?: { name: string } | null
  profiles?: { full_name: string; student_id?: string | null; program?: string | null; year_section?: string | null; contact?: string | null } | null
}

const sel = 'border border-stone-300 rounded-lg px-3 py-2 bg-white focus:outline-none focus:ring-2 focus:ring-amber-400'
const when = (iso?: string | null) => iso ? new Date(iso).toLocaleString([], { month: 'short', day: 'numeric', year: 'numeric', hour: 'numeric', minute: '2-digit' }) : '—'
const emptyForm = { qty: '1', name: '', category_id: '', condition: 'good', programs: ALL }
const prefix = 'EQ' // codes are made automatically and never shown

export default function AdminEquipment() {
  const { profile } = useAuth()
  const myProg = profile?.program ?? ''

  const [items, setItems] = useState<Item[]>([])
  const [cats, setCats] = useState<Cat[]>([])
  const [borrows, setBorrows] = useState<Borrow[]>([])
  const [err, setErr] = useState('')
  const [open, setOpen] = useState<Set<string>>(new Set())
  const [showForm, setShowForm] = useState(false)
  const [nf, setNf] = useState(emptyForm)
  const [ne, setNe] = useState<Record<string, string>>({})
  const [saving, setSaving] = useState(false)
  const [tick, setTick] = useState(0)
  const [notice, setNotice] = useState<{ ok: boolean; text: string } | null>(null)

  const [view, setView] = useState<'overdue' | 'unavailable' | null>(null)
  const [sent, setSent] = useState<Set<number>>(new Set())

  const load = async () => {
    const [eq, ct, br] = await Promise.all([
      supabase.from('equipment').select('*, categories(name)').order('code').range(0, 1999),
      supabase.from('categories').select('*').order('name'),
      supabase.from('borrow_requests')
        .select('id,equipment_id,borrower_id,status,due_date,due_at,date_borrowed,equipment(name),profiles(full_name,student_id,program,year_section,contact)'),
    ])
    if (eq.error) setErr(eq.error.message); else { setErr(''); setItems((eq.data ?? []) as unknown as Item[]) }
    if (!ct.error) setCats((ct.data ?? []) as Cat[])
    if (!br.error) setBorrows((br.data ?? []) as unknown as Borrow[])
  }
  useLive(load, ['equipment', 'borrow_requests'], [], 5000)
  useEffect(() => { const t = setInterval(() => setTick(n => n + 1), 20000); return () => clearInterval(t) }, [])

  const mine = useMemo(() => items.filter(i => inScope(i.programs, myProg)), [items, myProg])
  const outNow = useMemo(() => borrows.filter(b => b.status === 'borrowed' || isReturnReq(b.status)), [borrows])
  const lateB = (b: Borrow) => isLate(b.status, b.due_at, b.due_date)
  const groups = useMemo(() => groupsFor(myProg, items.map(i => i.programs)), [items, myProg])

  const summary = useMemo(() => {
    const ids = new Set(mine.map(i => i.id))
    return {
      available: mine.filter(i => i.status === 'available').length,
      borrowed: mine.filter(i => i.status === 'borrowed').length,
      overdue: outNow.filter(b => ids.has(b.equipment_id) && lateB(b)).length,
      unavailable: mine.filter(i => i.status === 'maintenance' || i.status === 'missing').length,
    }
  }, [mine, outNow, tick])

  const toggle = (k: string) => { const s = new Set(open); s.has(k) ? s.delete(k) : s.add(k); setOpen(s) }

  const nextNum = () => items.reduce((mx, i) => {
    if (!i.code.startsWith(prefix + '-')) return mx
    const n = parseInt(i.code.slice(prefix.length + 1), 10)
    return Number.isFinite(n) && n > mx ? n : mx
  }, 0)
  const codeAt = (n: number) => `${prefix}-${String(n).padStart(3, '0')}`
  const qty = Number(nf.qty)
  const allowedPrograms = myProg ? [ALL, canon(myProg)] : [ALL, ...PROGRAM_LIST.map(p => p.key)]

  const addItems = async () => {
    const e: Record<string, string> = {}
    if (!nf.name.trim()) e.name = 'Please enter the item name.'
    if (!nf.category_id) e.category_id = 'Please choose a category.'
    if (!Number.isInteger(qty) || qty < 1 || qty > 100) e.qty = 'Quantity must be a number from 1 to 100.'
    setNe(e); setNotice(null)
    if (Object.keys(e).length) return
    const start = nextNum() + 1
    const rows = Array.from({ length: qty }, (_, i) => ({
      code: codeAt(start + i), name: nf.name.trim(), category_id: Number(nf.category_id),
      programs: nf.programs, condition: nf.condition,
    }))
    setSaving(true)
    const { error } = await supabase.from('equipment').insert(rows)
    setSaving(false)
    if (error) { setNotice({ ok: false, text: error.code === '23505' ? 'Could not save. Please try again.' : error.message }); return }
    setNotice({ ok: true, text: `Added ${qty} × ${nf.name.trim()}.` })
    setNf(emptyForm); setNe({}); await load()
  }
  const setMinutes = async (id: number, m: number) => {
    const { error } = await supabase.from('categories').update({ borrow_minutes: m }).eq('id', id)
    setNotice(error ? { ok: false, text: error.message } : { ok: true, text: 'Borrow time saved.' }); load()
  }
  const remove = async (u: Item) => {
    if (!confirm(`Delete one ${u.name}?`)) return
    const { error } = await supabase.from('equipment').delete().eq('id', u.id)
    setNotice(error ? { ok: false, text: 'Cannot delete: this item has borrowing records.' } : { ok: true, text: `${u.name} deleted.` }); load()
  }
  const sendNotice = async (b: Borrow) => {
    const { error } = await sendOverdueNotice(b.borrower_id, b.equipment?.name ?? 'Your item', '')
    if (error) { setNotice({ ok: false, text: 'Could not send: ' + error.message }); return }
    setSent(s => new Set(s).add(b.id))
    setNotice({ ok: true, text: `Notice sent to ${b.profiles?.full_name ?? 'the student'}.` })
  }
  const sendBroken = async (b: Borrow, i: Item) => {
    const { error } = await sendItemNotice(b.borrower_id, i.name, i.status)
    setNotice(error ? { ok: false, text: 'Could not send: ' + error.message } : { ok: true, text: `Notice sent to ${b.profiles?.full_name ?? 'the student'}.` })
  }
  const lastBorrow = (id: number) => borrows.filter(b => b.equipment_id === id && b.date_borrowed)
    .sort((a, b) => b.date_borrowed!.localeCompare(a.date_borrowed!))[0]
  const fieldErr = (k: string) => ne[k] ? <p className="text-xs text-red-600 mt-1">{ne[k]}</p> : null
  const bad = (k: string) => ne[k] ? 'border-red-500' : ''
  const tile = 'block w-full text-left min-h-[7.5rem] rounded-2xl p-4 shadow-sm hover:shadow-md hover:-translate-y-0.5 transition'
  const face = (label: string, n: number) => <>
    <p className="text-4xl font-extrabold leading-none">{n}</p><p className="text-base font-semibold mt-2">{label} →</p></>
  const pill = (to: string, label: string, n: number, cls: string) => (
    <Link to={to} className={`${tile} ${cls}`}>{face(label, n)}</Link>)
  const opener = (v: 'overdue' | 'unavailable', label: string, n: number, cls: string) => (
    <button onClick={() => setView(view === v ? null : v)} className={`${tile} ${cls}`}>{face(label, n)}</button>)
  const overdueList = outNow.filter(b => lateB(b) && mine.some(i => i.id === b.equipment_id))
  const brokenList = mine.filter(i => i.status === 'maintenance' || i.status === 'missing')

  return (
    <div className="space-y-4">
      <div className="rounded-2xl bg-gradient-to-r from-sky-500 to-indigo-600 text-white p-5 shadow">
        <h1 className="text-2xl font-extrabold">Monitoring</h1>
        <p className="text-sm text-white/90 flex items-center gap-1.5"><span className="inline-block w-2 h-2 rounded-full bg-emerald-300 animate-pulse" /> Live · {myProg || 'all programs'} + items for all students</p>
      </div>
      {err && <p className="bg-red-50 text-red-700 rounded-lg px-3 py-2 text-sm">Could not load equipment: {err}</p>}
      {notice && <p className={`text-sm rounded-lg px-3 py-2 ${notice.ok ? 'bg-emerald-50 text-emerald-800' : 'bg-red-50 text-red-700'}`}>{notice.text}</p>}

      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        {pill('/list/available', 'Available', summary.available, 'bg-emerald-100 text-emerald-900')}
        {pill('/list/borrowed', 'Borrowed', summary.borrowed, 'bg-indigo-100 text-indigo-900')}
        {opener('overdue', 'Overdue', summary.overdue, 'bg-rose-100 text-rose-900')}
        {opener('unavailable', 'Maintenance / missing', summary.unavailable, 'bg-stone-200 text-stone-800')}
      </div>

      {view === 'overdue' && (
        <ul className="grid gap-3 sm:grid-cols-2">
          {overdueList.map(b => (
            <li key={b.id} className="bg-white/95 rounded-2xl shadow p-4 space-y-1">
              <p className="font-bold text-teal-900">{b.equipment?.name}</p>
              <p className="text-sm">👤 {b.profiles?.full_name ?? 'Unknown student'}</p>
              <p className="text-xs text-rose-600 font-semibold">Late by {lateBy(b.due_at, b.due_date)}</p>
              <button onClick={() => sendNotice(b)} className="bg-rose-600 hover:bg-rose-700 text-white rounded-lg px-4 py-2 text-sm font-semibold">{sent.has(b.id) ? '✓ Sent (send again)' : 'Send notice'}</button>
            </li>))}
          {overdueList.length === 0 && <li className="text-sm text-stone-500">No overdue items.</li>}
        </ul>)}
      {view === 'unavailable' && (
        <ul className="grid gap-3 sm:grid-cols-2">
          {brokenList.map(i => (
            <li key={i.id} className="bg-white/95 rounded-2xl shadow p-4 space-y-1">
              <p className="font-bold text-teal-900">{i.name}</p>
              <p className="text-sm text-rose-600 font-semibold">{i.status === 'missing' ? 'Missing item' : 'Under maintenance'}</p>
              <p className="text-sm">Last borrowed by: {lastBorrow(i.id)?.profiles?.full_name ?? 'no record'}</p>
              {lastBorrow(i.id) && <button onClick={() => sendBroken(lastBorrow(i.id), i)} className="bg-rose-600 hover:bg-rose-700 text-white rounded-lg px-4 py-2 text-sm font-semibold">{i.status === 'missing' ? 'Missing item' : 'Under maintenance'}</button>}
            </li>))}
          {brokenList.length === 0 && <li className="text-sm text-stone-500">No missing or maintenance items.</li>}
        </ul>)}

      <div className="flex flex-wrap gap-2">
        <button onClick={() => { setShowForm(!showForm); setNotice(null) }} className="bg-teal-700 hover:bg-teal-800 text-white font-semibold rounded-lg px-4 py-2">{showForm ? 'Close' : '+ Add item'}</button>
      </div>

      {showForm && (
        <div className="border border-amber-200 bg-amber-50/60 rounded-xl p-4 space-y-3">
          <p className="font-semibold text-teal-900">Add a new item</p>
          <div className="grid md:grid-cols-3 gap-3">
            <div><label className="text-xs text-stone-600">Item name</label>
              <input className={`${sel} w-full ${bad('name')}`} placeholder="e.g. Hacksaw" value={nf.name} onChange={e => setNf({ ...nf, name: e.target.value })} />{fieldErr('name')}</div>
            <div><label className="text-xs text-stone-600">How many units</label>
              <input className={`${sel} w-full ${bad('qty')}`} type="number" min={1} max={100} value={nf.qty} onChange={e => setNf({ ...nf, qty: e.target.value })} />{fieldErr('qty')}</div>
            <div><label className="text-xs text-stone-600">Category</label>
              <select className={`${sel} w-full ${bad('category_id')}`} value={nf.category_id} onChange={e => setNf({ ...nf, category_id: e.target.value })}>
                <option value="">Choose…</option>{cats.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}</select>{fieldErr('category_id')}</div>
          </div>
          <div className="grid md:grid-cols-2 gap-3">
            <div><label className="text-xs text-stone-600">Available to</label>
              <select className={`${sel} w-full`} value={nf.programs} onChange={e => setNf({ ...nf, programs: e.target.value })}>
                {allowedPrograms.map(p => <option key={p} value={p}>{p === ALL ? 'All programs (every student)' : `${labelOf(p)} only`}</option>)}
              </select></div>
            <div><label className="text-xs text-stone-600">Condition</label>
              <select className={`${sel} w-full`} value={nf.condition} onChange={e => setNf({ ...nf, condition: e.target.value })}>
                {['good', 'fair', 'damaged'].map(c => <option key={c}>{c}</option>)}</select></div>
          </div>
          <button disabled={saving} onClick={addItems} className="bg-amber-400 hover:bg-amber-500 disabled:opacity-60 text-teal-900 font-bold rounded-lg px-5 py-2">{saving ? 'Saving…' : 'Save item'}</button>
        </div>)}

      <section className="space-y-3">
        <h2 className="font-bold text-teal-900">Programs · tap one to see who borrowed its equipment</h2>
        {groups.map(g => {
          const gItems = mine.filter(i => inGroup(i.programs, g))
          const ids = new Set(gItems.map(i => i.id))
          const gOut = outNow.filter(b => ids.has(b.equipment_id))
          const gLate = gOut.filter(lateB).length
          const byName = new Map<string, Item[]>()
          for (const i of gItems) if (i.status === 'available') byName.set(i.name, [...(byName.get(i.name) ?? []), i])
          const freeCount = gItems.filter(i => i.status === 'available').length
          const isOpen = open.has(g)
          return (
            <div key={g} className="bg-white/90 rounded-2xl shadow overflow-hidden">
              <button onClick={() => toggle(g)} className="w-full flex flex-wrap items-center gap-2 p-4 text-left hover:bg-amber-50/60">
                <span className={`inline-flex w-7 h-7 items-center justify-center rounded-full bg-teal-100 text-teal-800 text-[10px] transition-transform ${isOpen ? 'rotate-180' : ''}`}>▼</span>
                <span className="font-bold text-teal-900 mr-auto">{labelOf(g)}</span>
                <span className="rounded-full px-2 py-0.5 text-xs font-semibold bg-emerald-100 text-emerald-700">{freeCount} available</span>
                <span className="rounded-full px-2 py-0.5 text-xs font-semibold bg-indigo-100 text-indigo-700">{gOut.length} borrowed</span>
                {gLate > 0 && <span className="rounded-full px-2 py-0.5 text-xs font-bold bg-rose-600 text-white">{gLate} overdue</span>}
              </button>
              {isOpen && (
                <div className="border-t p-4 space-y-4">
                  <div>
                    <p className="font-semibold text-teal-900 mb-2">Students who borrowed equipment</p>
                    {gOut.length === 0 ? <p className="text-sm text-stone-500">No one is borrowing from this program right now.</p> : (
                      <ul className="space-y-2">
                        {gOut.map(b => (
                          <li key={b.id} className={`rounded-xl border p-3 text-sm ${lateB(b) ? 'border-rose-300 bg-rose-50/60' : 'border-stone-200 bg-white'}`}>
                            <div className="flex flex-wrap items-center gap-2">
                              <span className="font-semibold text-teal-900">{b.equipment?.name}</span>
                              {lateB(b) && <span className="ml-auto rounded-full bg-rose-600 text-white text-xs font-bold px-2 py-0.5">OVERDUE · late by {lateBy(b.due_at, b.due_date)}</span>}
                            </div>
                            <p className="mt-1 text-stone-800">👤 <b>{b.profiles?.full_name ?? 'Unknown student'}</b></p>
                            <p className="text-xs text-stone-600">
                              {b.profiles?.student_id ? `ID ${b.profiles.student_id}` : 'No ID'}
                              {b.profiles?.program ? ` · ${b.profiles.program}` : ''}
                              {b.profiles?.year_section ? ` · ${b.profiles.year_section}` : ''}
                              {b.profiles?.contact ? ` · 📞 ${b.profiles.contact}` : ''}
                            </p>
                            <p className="text-xs text-stone-600 mt-1">Borrowed: <b>{when(b.date_borrowed)}</b> · Due: <b>{(b.due_at || b.due_date) ? fmtDue(b.due_at, b.due_date) : '—'}</b>{isReturnReq(b.status) ? ' · return requested' : ''}</p>
                          </li>))}
                      </ul>)}
                  </div>
                  <div>
                    <p className="font-semibold text-teal-900 mb-2">Available equipment in this program</p>
                    <ul className="space-y-2">
                      {[...byName.entries()].sort((a, b) => a[0].localeCompare(b[0])).map(([name, units]) => (
                        <li key={name} className="text-sm flex flex-wrap items-center gap-2">
                          <span className="font-medium">{name}</span>
                          <span className="text-xs text-emerald-700">{units.length} available · {units[0].categories?.name ?? ''}</span>
                          <button className="text-xs text-rose-600 underline" onClick={() => remove(units[units.length - 1])}>Delete one</button>
                        </li>))}
                      {byName.size === 0 && <li className="text-sm text-stone-500">No available equipment in this program.</li>}
                    </ul>
                  </div>
                </div>)}
            </div>)
        })}
      </section>

      <details className="bg-white/90 rounded-2xl shadow p-4">
        <summary className="font-bold text-teal-900 cursor-pointer">Borrow time per category</summary>
        <p className="text-xs text-stone-600 my-2">How long a student may keep an item. The timer starts when you click "Release item".</p>
        <div className="flex flex-wrap gap-3">
          {cats.map(c => {
            const cur = c.borrow_minutes ?? 60
            const opts = TIMES.includes(cur) ? TIMES : [...TIMES, cur].sort((a, b) => a - b)
            return (
              <label key={c.id} className="text-sm flex items-center gap-2">{c.name}
                <select className={sel} value={cur} onChange={e => setMinutes(c.id, +e.target.value)}>
                  {opts.map(m => <option key={m} value={m}>{minutesLabel(m)}</option>)}
                </select>
              </label>)
          })}
        </div>
      </details>
    </div>)
}