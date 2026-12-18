import { useEffect, useMemo, useState } from 'react'
import { supabase } from '../lib/supabase'
import { useAuth } from '../auth'
import { useLive } from '../live'
import { fmtDue, isLate, secondsLabel } from '../types'
import { ALL, PROGRAM_LIST, canon, groupsFor, inGroup, inScope, isReturnReq, labelOf, lateBy, sendItemNotice, sendOverdueNotice } from '../monitor'

// Borrow time options in SECONDS: 10 sec up to 1 week
const TIMES = [10, 30, 60, 300, 600, 900, 1800, 3600, 7200, 14400, 28800, 43200, 86400, 172800, 259200, 604800]
type Item = { id: number; code: string; name: string; condition: string; status: string; programs?: string | null; categories?: { name: string } | null }
type Cat = { id: number; name: string; borrow_minutes?: number | null; borrow_seconds?: number | null }
type Borrow = {
  id: number; equipment_id: number; borrower_id: string; status: string; due_date: string; due_at: string | null; date_borrowed: string | null
  equipment?: { name: string } | null
  profiles?: { full_name: string; student_id?: string | null; program?: string | null; year_section?: string | null; contact?: string | null } | null
}
type StatusKey = 'available' | 'borrowed' | 'overdue' | 'maintenance' | 'missing'

const sel = 'border border-stone-300 rounded-lg px-3 py-2 bg-white focus:outline-none focus:ring-2 focus:ring-amber-400'
const when = (iso?: string | null) => iso ? new Date(iso).toLocaleString([], { month: 'short', day: 'numeric', year: 'numeric', hour: 'numeric', minute: '2-digit' }) : '—'
const emptyForm = { qty: '1', name: '', category_id: '', condition: 'good', programs: ALL }
const prefix = 'EQ' // codes are made automatically and never shown
const ALL_VIEW = '__all__'
const secsOf = (c: Cat) => c.borrow_seconds ?? (c.borrow_minutes ?? 60) * 60

const STATUS_TILES: { key: StatusKey; label: string; cls: string; ring: string }[] = [
  { key: 'available', label: 'Available', cls: 'bg-emerald-100 text-emerald-900', ring: 'ring-emerald-500' },
  { key: 'borrowed', label: 'Borrowed', cls: 'bg-indigo-100 text-indigo-900', ring: 'ring-indigo-500' },
  { key: 'overdue', label: 'Overdue', cls: 'bg-rose-100 text-rose-900', ring: 'ring-rose-500' },
  { key: 'maintenance', label: 'Maintenance', cls: 'bg-amber-100 text-amber-900', ring: 'ring-amber-500' },
  { key: 'missing', label: 'Missing', cls: 'bg-stone-200 text-stone-800', ring: 'ring-stone-500' },
]

export default function AdminEquipment() {
  const { profile } = useAuth()
  const myProg = profile?.role === 'admin' ? '' : (profile?.program ?? '')

  const [items, setItems] = useState<Item[]>([])
  const [cats, setCats] = useState<Cat[]>([])
  const [borrows, setBorrows] = useState<Borrow[]>([])
  const [err, setErr] = useState('')
  const [showForm, setShowForm] = useState(false)
  const [nf, setNf] = useState(emptyForm)
  const [ne, setNe] = useState<Record<string, string>>({})
  const [saving, setSaving] = useState(false)
  const [tick, setTick] = useState(0)
  const [notice, setNotice] = useState<{ ok: boolean; text: string } | null>(null)
  const [prog, setProg] = useState<string>(ALL_VIEW)
  const [statusView, setStatusView] = useState<StatusKey>('available')
  const [sent, setSent] = useState<Set<number>>(new Set())
  const [listMin, setListMin] = useState(false)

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

  // one button per program (always shown), plus any other program found in the data
  const progKeys = useMemo(() => {
    const set = new Set<string>(['ALL', ...PROGRAM_LIST.map(p => p.key)])
    groupsFor(myProg, items.map(i => i.programs)).forEach(g => set.add(g))
    return [...set]
  }, [items, myProg])

  const countsFor = (list: Item[]) => {
    const ids = new Set(list.map(i => i.id))
    return {
      total: list.length,
      available: list.filter(i => i.status === 'available').length,
      borrowed: list.filter(i => i.status === 'borrowed').length,
      overdue: outNow.filter(b => ids.has(b.equipment_id) && lateB(b)).length,
      maintenance: list.filter(i => i.status === 'maintenance').length,
      missing: list.filter(i => i.status === 'missing').length,
    }
  }

  const perProgram = useMemo(() => {
    const m = new Map<string, ReturnType<typeof countsFor>>()
    m.set(ALL_VIEW, countsFor(mine))
    for (const g of progKeys) m.set(g, countsFor(mine.filter(i => inGroup(i.programs, g))))
    return m
  }, [mine, outNow, progKeys, tick])

  const viewItems = useMemo(
    () => prog === ALL_VIEW ? mine : mine.filter(i => inGroup(i.programs, prog)),
    [mine, prog])
  const viewIds = useMemo(() => new Set(viewItems.map(i => i.id)), [viewItems])
  const counts = perProgram.get(prog) ?? countsFor([])
  const viewTitle = prog === ALL_VIEW ? 'All programs' : labelOf(prog)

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

  // Saves the borrow time in seconds. borrow_minutes is kept in sync (rounded up) for older code.
  const setSeconds = async (id: number, s: number) => {
    const { data, error } = await supabase.from('categories')
      .update({ borrow_seconds: s, borrow_minutes: Math.max(1, Math.ceil(s / 60)) })
      .eq('id', id).select()
    if (error) { setNotice({ ok: false, text: error.message }); return }
    if (!data || data.length === 0) { setNotice({ ok: false, text: 'Not saved: no permission to edit categories.' }); return }
    setCats(cs => cs.map(c => c.id === id ? { ...c, borrow_seconds: s, borrow_minutes: Math.max(1, Math.ceil(s / 60)) } : c))
    setNotice({ ok: true, text: 'Borrow time saved.' })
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

  // ----- lists for the selected program and status -----
  const borrowedRows = outNow.filter(b => viewIds.has(b.equipment_id))
  const overdueRows = borrowedRows.filter(lateB)
  const availableByName = (() => {
    const m = new Map<string, Item[]>()
    for (const i of viewItems) if (i.status === 'available') m.set(i.name, [...(m.get(i.name) ?? []), i])
    return [...m.entries()].sort((a, b) => a[0].localeCompare(b[0]))
  })()
  const brokenRows = viewItems.filter(i => i.status === statusView)
  const listTitle = statusView === 'available' ? 'Available equipment'
    : statusView === 'borrowed' ? 'Students who borrowed equipment'
    : statusView === 'overdue' ? 'Overdue items'
    : statusView === 'missing' ? 'Missing items' : 'Items under maintenance'

  const borrowerCard = (b: Borrow) => (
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
      {lateB(b) && (
        <button onClick={() => sendNotice(b)} className="mt-2 bg-rose-600 hover:bg-rose-700 text-white rounded-lg px-4 py-2 text-sm font-semibold">
          {sent.has(b.id) ? '✓ Sent (send again)' : 'Send overdue notice'}
        </button>)}
    </li>)

  return (
    <div className="space-y-4">
      <div className="rounded-2xl bg-gradient-to-r from-sky-500 to-indigo-600 text-white p-5 shadow">
        <h1 className="text-2xl font-extrabold">Monitoring</h1>
        <p className="text-sm text-white/90 flex items-center gap-1.5"><span className="inline-block w-2 h-2 rounded-full bg-emerald-300 animate-pulse" /> Live · {myProg || 'all programs'} + items for all students</p>
      </div>
      {err && <p className="bg-red-50 text-red-700 rounded-lg px-3 py-2 text-sm">Could not load equipment: {err}</p>}
      {notice && <p className={`text-sm rounded-lg px-3 py-2 ${notice.ok ? 'bg-emerald-50 text-emerald-800' : 'bg-red-50 text-red-700'}`}>{notice.text}</p>}

      <section className="space-y-2">
        <h2 className="font-bold text-teal-900">Choose a program to monitor</h2>
        <div className="flex flex-wrap gap-2">
          {[ALL_VIEW, ...progKeys].map(g => {
            const c = perProgram.get(g)
            const active = prog === g
            return (
              <button key={g} onClick={() => setProg(g)}
                className={`relative rounded-full px-4 py-2 text-sm font-semibold shadow-sm transition ${active ? 'bg-teal-700 text-white' : 'bg-white/90 text-teal-900 hover:bg-amber-50'}`}>
                {g === ALL_VIEW ? 'All programs' : g === 'ALL' ? 'Shared' : g}
                <span className={`ml-2 text-xs ${active ? 'text-white/80' : 'text-stone-500'}`}>{c?.total ?? 0}</span>
                {(c?.overdue ?? 0) > 0 && (
                  <span className="absolute -top-1.5 -right-1.5 min-w-[18px] h-[18px] px-1 grid place-items-center rounded-full bg-rose-500 text-white text-[10px] font-bold">{c!.overdue}</span>)}
              </button>)
          })}
        </div>
      </section>

      <section className="space-y-3">
        <h2 className="font-bold text-teal-900">{viewTitle} · {counts.total} items</h2>
        <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
          {STATUS_TILES.map(t => (
            <button key={t.key} onClick={() => setStatusView(t.key)}
              className={`text-left min-h-[6.5rem] rounded-2xl p-4 shadow-sm hover:shadow-md transition ${t.cls} ${statusView === t.key ? `ring-2 ${t.ring}` : ''}`}>
              <p className="text-4xl font-extrabold leading-none">{counts[t.key]}</p>
              <p className="text-base font-semibold mt-2">{t.label} →</p>
            </button>))}
        </div>

        <div className="bg-white/90 rounded-2xl shadow p-4 space-y-3">
          {/* tap the title to open or close, like "Borrow time per category" */}
          <button
            onClick={() => setListMin(m => !m)}
            aria-expanded={!listMin}
            title={listMin ? 'Show list' : 'Hide list'}
            className="w-full flex items-center gap-2 text-left font-bold text-teal-900 cursor-pointer">
            <span className="text-[0.65em] leading-none">{listMin ? '▶' : '▼'}</span>
            <span>{listTitle} · {viewTitle}</span>
          </button>
          {!listMin && statusView === 'available' && (<>
            <ul className="space-y-2">
              {availableByName.map(([name, units]) => (
                <li key={name} className="text-sm flex flex-wrap items-center gap-2">
                  <span className="font-medium">{name}</span>
                  <span className="text-xs text-emerald-700">{units.length} available · {units[0].categories?.name ?? ''}</span>
                  <button className="text-xs text-rose-600 underline" onClick={() => remove(units[units.length - 1])}>Delete one</button>
                </li>))}
              {availableByName.length === 0 && <li className="text-sm text-stone-500">No available equipment here.</li>}
            </ul>
          </>)}

          {!listMin && statusView === 'borrowed' && (<>
            <ul className="space-y-2">
              {borrowedRows.map(borrowerCard)}
              {borrowedRows.length === 0 && <li className="text-sm text-stone-500">No one is borrowing from here right now.</li>}
            </ul>
          </>)}

          {!listMin && statusView === 'overdue' && (<>
            <ul className="space-y-2">
              {overdueRows.map(borrowerCard)}
              {overdueRows.length === 0 && <li className="text-sm text-stone-500">No overdue items. 🎉</li>}
            </ul>
          </>)}

          {!listMin && (statusView === 'maintenance' || statusView === 'missing') && (<>
            <ul className="space-y-2">
              {brokenRows.map(i => {
                const lb = lastBorrow(i.id)
                return (
                  <li key={i.id} className="rounded-xl border border-stone-200 bg-white p-3 text-sm space-y-1">
                    <p className="font-semibold text-teal-900">{i.name} <span className="text-xs font-normal text-stone-500">{i.categories?.name ?? ''}</span></p>
                    <p className="text-xs text-stone-600">Condition: {i.condition} · For: {i.programs ?? 'All programs'}</p>
                    <p>Last borrowed by: {lb?.profiles?.full_name ?? 'no record'}</p>
                    {lb && (
                      <button onClick={() => sendBroken(lb, i)} className="bg-rose-600 hover:bg-rose-700 text-white rounded-lg px-4 py-2 text-sm font-semibold">
                        {i.status === 'missing' ? 'Send missing item notice' : 'Send maintenance notice'}
                      </button>)}
                  </li>)
              })}
              {brokenRows.length === 0 && <li className="text-sm text-stone-500">Nothing here.</li>}
            </ul>
          </>)}
        </div>
      </section>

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

      <details className="bg-white/90 rounded-2xl shadow p-4">
        <summary className="font-bold text-teal-900 cursor-pointer">Borrow time per category</summary>
        <p className="text-xs text-stone-600 my-2">How long a student may keep an item, from 10 seconds up to 1 week. The timer starts when you click "Release item".</p>
        <div className="flex flex-wrap gap-3">
          {cats.map(c => {
            const cur = secsOf(c)
            const opts = TIMES.includes(cur) ? TIMES : [...TIMES, cur].sort((a, b) => a - b)
            return (
              <label key={c.id} className="text-sm flex items-center gap-2">{c.name}
                <select className={sel} value={cur} onChange={e => setSeconds(c.id, +e.target.value)}>
                  {opts.map(s => <option key={s} value={s}>{secondsLabel(s)}</option>)}
                </select>
              </label>)
          })}
        </div>
      </details>
    </div>)
}