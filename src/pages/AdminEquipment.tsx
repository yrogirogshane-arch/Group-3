import { Fragment, useEffect, useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { supabase } from '../lib/supabase'
import { useLive } from '../live'
import { useAuth } from '../auth'
import { fmtDue, isLate, minutesLabel } from '../types'
import { ALL, PROGRAMS, inScope } from '../monitor'

const TIMES = [10, 30, 60, 120, 240, 480, 1440, 4320, 10080]
type Item = { id: number; code: string; name: string; condition: string; status: string; programs?: string | null; categories?: { name: string } | null }
type Cat = { id: number; name: string; borrow_minutes?: number }
type Borrow = { id: number; equipment_id: number; due_date: string; due_at: string | null; profiles?: { full_name: string; program?: string | null; year_section?: string | null } | null }

const sel = 'border border-stone-300 rounded-lg px-3 py-2 bg-white focus:outline-none focus:ring-2 focus:ring-amber-400'
const chipColor = (s: string) => s === 'available' ? 'bg-emerald-100 text-emerald-800' : s === 'borrowed' ? 'bg-indigo-100 text-indigo-800' : 'bg-rose-100 text-rose-800'
const emptyForm = { prefix: '', qty: '1', name: '', category_id: '', condition: 'good', programs: ALL }

export default function AdminEquipment() {
  const { profile } = useAuth()
  const myProg = profile?.program ?? ''

  const [items, setItems] = useState<Item[]>([])
  const [cats, setCats] = useState<Cat[]>([])
  const [borrows, setBorrows] = useState<Borrow[]>([])
  const [err, setErr] = useState('')
  const [q, setQ] = useState(''); const [cat, setCat] = useState('All'); const [scope, setScope] = useState('all')
  const [open, setOpen] = useState<Set<string>>(new Set())
  const [showForm, setShowForm] = useState(false)
  const [nf, setNf] = useState(emptyForm)
  const [ne, setNe] = useState<Record<string, string>>({})
  const [saving, setSaving] = useState(false)
  const [tick, setTick] = useState(0)
  const [notice, setNotice] = useState<{ ok: boolean; text: string } | null>(null)

  const load = async () => {
    const [eq, ct, br] = await Promise.all([
      supabase.from('equipment').select('*, categories(name)').order('code').range(0, 1999),
      supabase.from('categories').select('*').order('name'),
      supabase.from('borrow_requests').select('id,equipment_id,due_date,due_at,profiles(full_name,program,year_section)').eq('status', 'borrowed'),
    ])
    if (eq.error) setErr(eq.error.message); else { setErr(''); setItems((eq.data ?? []) as unknown as Item[]) }
    if (!ct.error) setCats((ct.data ?? []) as Cat[])
    if (!br.error) setBorrows((br.data ?? []) as unknown as Borrow[])
  }
  useLive(load, ['equipment', 'borrow_requests'], [], 5000)
  useEffect(() => { const t = setInterval(() => setTick(n => n + 1), 20000); return () => clearInterval(t) }, [])

  const mine = useMemo(() => items.filter(i => inScope(i.programs, myProg)), [items, myProg])
  const borrowOf = useMemo(() => new Map(borrows.map(b => [b.equipment_id, b])), [borrows])
  const lateUnit = (id: number) => { const b = borrowOf.get(id); return !!b && isLate('borrowed', b.due_at, b.due_date) }

  const summary = useMemo(() => ({
    available: mine.filter(i => i.status === 'available').length,
    borrowed: mine.filter(i => i.status === 'borrowed').length,
    overdue: mine.filter(i => i.status === 'borrowed' && lateUnit(i.id)).length,
    unavailable: mine.filter(i => i.status === 'maintenance' || i.status === 'missing').length,
  }), [mine, borrowOf, tick])

  const categories = useMemo(() => ['All', ...Array.from(new Set(mine.map(i => i.categories?.name ?? 'Uncategorized'))).sort()], [mine])
  const groups = useMemo(() => {
    const m = new Map<string, { key: string; name: string; cat: string; programs: string; units: Item[] }>()
    for (const it of mine) {
      const c = it.categories?.name ?? 'Uncategorized'
      const progs = it.programs ?? ALL
      if (cat !== 'All' && c !== cat) continue
      if (scope === 'shared' && !progs.includes('All')) continue
      if (scope === 'mine' && progs.includes('All')) continue
      if (q && !`${it.name} ${it.code}`.toLowerCase().includes(q.toLowerCase())) continue
      const key = `${it.name}|${progs}`
      const g = m.get(key) ?? { key, name: it.name, cat: c, programs: progs, units: [] }
      g.units.push(it); m.set(key, g)
    }
    return [...m.values()].sort((a, b) => a.cat.localeCompare(b.cat) || a.name.localeCompare(b.name))
  }, [mine, q, cat, scope])
  const toggle = (key: string) => { const s = new Set(open); s.has(key) ? s.delete(key) : s.add(key); setOpen(s) }

  const prefix = nf.prefix.trim().toUpperCase()
  const nextNum = () => items.reduce((mx, i) => {
    if (!i.code.startsWith(prefix + '-')) return mx
    const n = parseInt(i.code.slice(prefix.length + 1), 10)
    return Number.isFinite(n) && n > mx ? n : mx
  }, 0)
  const codeAt = (n: number) => `${prefix}-${String(n).padStart(3, '0')}`
  const qty = Number(nf.qty)
  const preview = /^[A-Z]{2,5}$/.test(prefix) && Number.isInteger(qty) && qty >= 1 && qty <= 100
    ? (qty === 1 ? codeAt(nextNum() + 1) : `${codeAt(nextNum() + 1)} to ${codeAt(nextNum() + qty)}`) : ''
  const allowedPrograms = myProg ? [ALL, myProg] : [ALL, ...PROGRAMS]

  const addItems = async () => {
    const e: Record<string, string> = {}
    if (!/^[A-Z]{2,5}$/.test(prefix)) e.prefix = 'Enter 2 to 5 letters for the code (example: HSW).'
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
    if (error) { setNotice({ ok: false, text: error.code === '23505' ? 'One of these codes already exists. Please try again.' : error.message }); return }
    setNotice({ ok: true, text: `Added ${qty} × ${nf.name.trim()} for ${nf.programs} (${rows[0].code}${qty > 1 ? ' to ' + rows[qty - 1].code : ''}).` })
    setNf(emptyForm); setNe({}); await load()
  }
  const setMinutes = async (id: number, m: number) => {
    const { error } = await supabase.from('categories').update({ borrow_minutes: m }).eq('id', id)
    setNotice(error ? { ok: false, text: error.message } : { ok: true, text: 'Borrow time saved.' }); load()
  }
  const remove = async (u: Item) => {
    if (!confirm(`Delete ${u.code}?`)) return
    const { error } = await supabase.from('equipment').delete().eq('id', u.id)
    setNotice(error ? { ok: false, text: 'Cannot delete: this item has borrowing records.' } : { ok: true, text: `${u.code} deleted.` }); load()
  }
  const fieldErr = (k: string) => ne[k] ? <p className="text-xs text-red-600 mt-1">{ne[k]}</p> : null
  const bad = (k: string) => ne[k] ? 'border-red-500' : ''
  const pill = (label: string, n: number, cls: string) => (
    <div className={`rounded-xl px-3 py-2 ${cls}`}><p className="text-2xl font-extrabold leading-none">{n}</p><p className="text-xs mt-1">{label}</p></div>)

  return (
    <div className="space-y-4">
      <div className="rounded-2xl bg-gradient-to-r from-sky-500 to-indigo-600 text-white p-5 flex flex-wrap items-center justify-between gap-2 shadow">
        <div>
          <h1 className="text-2xl font-extrabold">Monitoring</h1>
          <p className="text-sm text-white/90 flex items-center gap-1.5"><span className="inline-block w-2 h-2 rounded-full bg-emerald-300 animate-pulse" /> Live · {myProg || 'all programs'} + items for all students</p>
        </div>
        <Link to="/" className="bg-white text-indigo-700 rounded-full px-4 py-1.5 text-sm font-medium">← Back to Home</Link>
      </div>
      {err && <p className="bg-red-50 text-red-700 rounded-lg px-3 py-2 text-sm">Could not load equipment: {err}</p>}
      {notice && <p className={`text-sm rounded-lg px-3 py-2 ${notice.ok ? 'bg-emerald-50 text-emerald-800' : 'bg-red-50 text-red-700'}`}>{notice.text}</p>}

      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
        {pill('Available', summary.available, 'bg-emerald-100 text-emerald-900')}
        {pill('Borrowed', summary.borrowed, 'bg-indigo-100 text-indigo-900')}
        {pill('Overdue', summary.overdue, 'bg-rose-100 text-rose-900')}
        {pill('Maintenance / missing', summary.unavailable, 'bg-stone-200 text-stone-800')}
      </div>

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

      <section className="bg-white/90 rounded-2xl shadow p-4">
        <div className="flex flex-wrap items-center gap-2 mb-3">
          <h2 className="font-bold text-teal-900 mr-auto">Equipment monitoring</h2>
          <input className={sel} placeholder="Search item or code…" value={q} onChange={e => setQ(e.target.value)} />
          <select className={sel} value={scope} onChange={e => setScope(e.target.value)} aria-label="Filter by program">
            <option value="all">All I monitor</option>
            <option value="shared">For all students</option>
            <option value="mine">{myProg ? `${myProg} only` : 'Program-specific only'}</option>
          </select>
          <select className={sel} value={cat} onChange={e => setCat(e.target.value)} aria-label="Filter by category">{categories.map(c => <option key={c}>{c}</option>)}</select>
          <button onClick={() => { setShowForm(!showForm); setNotice(null) }} className="bg-teal-700 hover:bg-teal-800 text-white font-semibold rounded-lg px-4 py-2">{showForm ? 'Close' : '+ Add item'}</button>
        </div>

        {showForm && (
          <div className="border border-amber-200 bg-amber-50/60 rounded-xl p-4 mb-4 space-y-3">
            <p className="font-semibold text-teal-900">Add a new item</p>
            <div className="grid md:grid-cols-4 gap-3">
              <div><label className="text-xs text-stone-600">Item name</label>
                <input className={`${sel} w-full ${bad('name')}`} placeholder="e.g. Hacksaw" value={nf.name} onChange={e => setNf({ ...nf, name: e.target.value })} />{fieldErr('name')}</div>
              <div><label className="text-xs text-stone-600">Code letters</label>
                <input className={`${sel} w-full uppercase ${bad('prefix')}`} placeholder="e.g. HSW" maxLength={5} value={nf.prefix} onChange={e => setNf({ ...nf, prefix: e.target.value })} />{fieldErr('prefix')}</div>
              <div><label className="text-xs text-stone-600">How many units</label>
                <input className={`${sel} w-full ${bad('qty')}`} type="number" min={1} max={100} value={nf.qty} onChange={e => setNf({ ...nf, qty: e.target.value })} />{fieldErr('qty')}</div>
              <div><label className="text-xs text-stone-600">Category</label>
                <select className={`${sel} w-full ${bad('category_id')}`} value={nf.category_id} onChange={e => setNf({ ...nf, category_id: e.target.value })}>
                  <option value="">Choose…</option>{cats.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}</select>{fieldErr('category_id')}</div>
            </div>
            <div className="grid md:grid-cols-2 gap-3">
              <div><label className="text-xs text-stone-600">Available to</label>
                <select className={`${sel} w-full`} value={nf.programs} onChange={e => setNf({ ...nf, programs: e.target.value })}>
                  {allowedPrograms.map(p => <option key={p} value={p}>{p === ALL ? 'All programs (every student)' : `${p} only`}</option>)}
                </select></div>
              <div><label className="text-xs text-stone-600">Condition</label>
                <select className={`${sel} w-full`} value={nf.condition} onChange={e => setNf({ ...nf, condition: e.target.value })}>
                  {['good', 'fair', 'damaged'].map(c => <option key={c}>{c}</option>)}</select></div>
            </div>
            <div className="flex items-center gap-3">
              <button disabled={saving} onClick={addItems} className="bg-amber-400 hover:bg-amber-500 disabled:opacity-60 text-teal-900 font-bold rounded-lg px-5 py-2">{saving ? 'Saving…' : 'Save item'}</button>
              {preview && <p className="text-sm text-stone-700">Codes to be created: <span className="font-mono font-semibold">{preview}</span></p>}
            </div>
          </div>)}

        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead><tr className="text-left text-stone-500 border-b"><th className="py-2">Category</th><th>Item</th><th>For</th><th className="text-right">Status</th></tr></thead>
            <tbody>
              {groups.map(g => {
                const avail = g.units.filter(u => u.status === 'available').length
                const out = g.units.filter(u => u.status === 'borrowed').length
                const late = g.units.filter(u => u.status === 'borrowed' && lateUnit(u.id)).length
                return (
                  <Fragment key={g.key}>
                    <tr className="border-b cursor-pointer hover:bg-amber-50/60" onClick={() => toggle(g.key)}>
                      <td className="py-3 text-stone-600">{g.cat}</td>
                      <td className="font-medium">
                        <span className={`inline-flex w-6 h-6 mr-2 items-center justify-center rounded-full bg-teal-100 text-teal-800 text-[10px] transition-transform ${open.has(g.key) ? 'rotate-180' : ''}`}>▼</span>
                        {g.name} <span className="text-xs font-mono text-stone-500">{g.units[0].code} – {g.units[g.units.length - 1].code}</span>
                      </td>
                      <td><span className={`rounded-full px-2 py-0.5 text-xs font-semibold ${g.programs.includes('All') ? 'bg-sky-100 text-sky-800' : 'bg-violet-100 text-violet-800'}`}>{g.programs.includes('All') ? 'All students' : g.programs}</span></td>
                      <td className="text-right whitespace-nowrap">
                        <span className="rounded-full px-2 py-0.5 text-xs font-semibold bg-emerald-100 text-emerald-700">{avail} free</span>{' '}
                        {out > 0 && <span className="rounded-full px-2 py-0.5 text-xs font-semibold bg-indigo-100 text-indigo-700">{out} out</span>}{' '}
                        {late > 0 && <span className="rounded-full px-2 py-0.5 text-xs font-bold bg-rose-600 text-white">{late} overdue</span>}
                      </td>
                    </tr>
                    {open.has(g.key) && (
                      <tr className="border-b bg-stone-50"><td colSpan={4} className="py-2 px-3">
                        <ul className="divide-y">
                          {g.units.map(u => {
                            const b = borrowOf.get(u.id); const isLateU = !!b && isLate('borrowed', b.due_at, b.due_date)
                            return (
                              <li key={u.id} className="flex flex-wrap items-center gap-x-3 gap-y-1 py-2">
                                <span className={`font-mono text-xs rounded px-2 py-1 ${chipColor(u.status)}`}>{u.code}</span>
                                <span className="capitalize text-stone-600">{u.status}</span>
                                {b
                                  ? <span className="text-stone-800">👤 {b.profiles?.full_name} <span className="text-stone-500">{b.profiles?.program ?? ''} {b.profiles?.year_section ?? ''}</span></span>
                                  : <span className="text-stone-400">No borrower</span>}
                                {b && <span className={`ml-auto text-xs ${isLateU ? 'text-rose-600 font-bold' : 'text-stone-500'}`}>{isLateU ? 'OVERDUE · was due ' : 'due '}{fmtDue(b.due_at, b.due_date)}</span>}
                                {!b && u.status === 'available' && <button className="ml-auto text-rose-600 hover:text-rose-800 text-xs" onClick={() => remove(u)}>✕ Delete</button>}
                              </li>)
                          })}
                        </ul>
                      </td></tr>)}
                  </Fragment>)
              })}
              {groups.length === 0 && <tr><td colSpan={4} className="py-6 text-center text-stone-500">No items match your search.</td></tr>}
            </tbody>
          </table>
        </div>
        <p className="text-xs text-stone-500 mt-2">{groups.length} item types monitored. Tap a row to see every unit and who is borrowing it. Updates automatically.</p>
      </section>
    </div>)
}