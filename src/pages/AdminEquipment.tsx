import { Fragment, useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { supabase } from '../lib/supabase'
import { useLive } from '../live'
import { minutesLabel } from '../types'

const PROGRAMS = ['BSIT', 'BIT Electrical', 'BIT Electronics', 'BIT CompTech', 'BIT Drafting', 'BSMX']
const TIMES = [10, 30, 60, 120, 240, 480, 1440, 4320, 10080]
type Item = { id: number; code: string; name: string; condition: string; status: string; programs?: string | null; categories?: { name: string } | null }
type Cat = { id: number; name: string; borrow_minutes?: number }
type Group = { name: string; cat: string; programs: string; units: Item[]; available: number }

const forProgram = (it: Item, p: string) => { const t = it.programs ?? 'All programs'; return t.includes('All') || t.includes(p) }
const sel = 'border border-stone-300 rounded-lg px-3 py-2 bg-white focus:outline-none focus:ring-2 focus:ring-amber-400'
const chipColor = (s: string) => s === 'available' ? 'bg-emerald-100 text-emerald-800' : s === 'borrowed' ? 'bg-indigo-100 text-indigo-800' : 'bg-rose-100 text-rose-800'
const emptyForm = { prefix: '', qty: '1', name: '', category_id: '', condition: 'good', all: true, progs: [] as string[] }

export default function AdminEquipment() {
  const [items, setItems] = useState<Item[]>([])
  const [cats, setCats] = useState<Cat[]>([])
  const [err, setErr] = useState('')
  const [q, setQ] = useState(''); const [cat, setCat] = useState('All'); const [prog, setProg] = useState('All')
  const [open, setOpen] = useState<Set<string>>(new Set())
  const [showForm, setShowForm] = useState(false)
  const [nf, setNf] = useState(emptyForm)
  const [ne, setNe] = useState<Record<string, string>>({})
  const [saving, setSaving] = useState(false)
  const [notice, setNotice] = useState<{ ok: boolean; text: string } | null>(null)

  const load = async () => {
    const [eq, ct] = await Promise.all([
      supabase.from('equipment').select('*, categories(name)').order('code').range(0, 1999),
      supabase.from('categories').select('*').order('name'),
    ])
    if (eq.error) setErr(eq.error.message); else { setErr(''); setItems((eq.data ?? []) as unknown as Item[]) }
    if (!ct.error) setCats((ct.data ?? []) as Cat[])
  }
  useLive(load, ['equipment'])

  const categories = useMemo(() => ['All', ...Array.from(new Set(items.map(i => i.categories?.name ?? 'Uncategorized'))).sort()], [items])
  const groups = useMemo(() => {
    const m = new Map<string, Group>()
    for (const it of items) {
      const c = it.categories?.name ?? 'Uncategorized'
      if (cat !== 'All' && c !== cat) continue
      if (prog !== 'All' && !forProgram(it, prog)) continue
      if (q && !`${it.name} ${it.code}`.toLowerCase().includes(q.toLowerCase())) continue
      const g = m.get(it.name) ?? { name: it.name, cat: c, programs: it.programs ?? 'All programs', units: [], available: 0 }
      g.units.push(it); if (it.status === 'available') g.available++
      m.set(it.name, g)
    }
    return [...m.values()].sort((a, b) => a.cat.localeCompare(b.cat) || a.name.localeCompare(b.name))
  }, [items, q, cat, prog])
  const toggle = (name: string) => { const s = new Set(open); s.has(name) ? s.delete(name) : s.add(name); setOpen(s) }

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

  const addItems = async () => {
    const e: Record<string, string> = {}
    if (!/^[A-Z]{2,5}$/.test(prefix)) e.prefix = 'Enter 2 to 5 letters for the code (example: HSW).'
    if (!nf.name.trim()) e.name = 'Please enter the item name.'
    if (!nf.category_id) e.category_id = 'Please choose a category.'
    if (!Number.isInteger(qty) || qty < 1 || qty > 100) e.qty = 'Quantity must be a number from 1 to 100.'
    if (!nf.all && nf.progs.length === 0) e.progs = 'Choose at least one program, or tick All programs.'
    setNe(e); setNotice(null)
    if (Object.keys(e).length) return
    const start = nextNum() + 1
    const rows = Array.from({ length: qty }, (_, i) => ({
      code: codeAt(start + i), name: nf.name.trim(), category_id: Number(nf.category_id),
      programs: nf.all ? 'All programs' : nf.progs.join(', '), condition: nf.condition,
    }))
    setSaving(true)
    const { error } = await supabase.from('equipment').insert(rows)
    setSaving(false)
    if (error) { setNotice({ ok: false, text: error.code === '23505' ? 'One of these codes already exists. Please try again.' : error.message }); return }
    setNotice({ ok: true, text: `Added ${qty} × ${nf.name.trim()} (${rows[0].code}${qty > 1 ? ' to ' + rows[qty - 1].code : ''}).` })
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

  return (
    <div className="space-y-4">
      <div className="rounded-2xl bg-gradient-to-r from-sky-500 to-indigo-600 text-white p-5 flex flex-wrap items-center justify-between gap-2 shadow">
        <h1 className="text-2xl font-extrabold">Equipment</h1>
        <Link to="/" className="bg-white text-indigo-700 rounded-full px-4 py-1.5 text-sm font-medium">← Back to Home</Link>
      </div>
      {err && <p className="bg-red-50 text-red-700 rounded-lg px-3 py-2 text-sm">Could not load equipment: {err}</p>}
      {notice && <p className={`text-sm rounded-lg px-3 py-2 ${notice.ok ? 'bg-emerald-50 text-emerald-800' : 'bg-red-50 text-red-700'}`}>{notice.text}</p>}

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
        <div className="flex flex-wrap gap-2">
          {PROGRAMS.map(p => (
            <button key={p} onClick={() => setProg(prog === p ? 'All' : p)}
              className={`rounded-full border px-3 py-1.5 text-sm ${prog === p ? 'border-amber-400 bg-amber-50 font-semibold' : 'border-stone-200 hover:border-amber-400'}`}>
              {p} <span className="text-xs text-stone-500">({items.filter(i => forProgram(i, p)).length})</span>
            </button>))}
        </div>
      </section>

      <section className="bg-white/90 rounded-2xl shadow p-4">
        <div className="flex flex-wrap items-center gap-2 mb-3">
          <h2 className="font-bold text-teal-900 mr-auto">Equipment catalog</h2>
          <input className={sel} placeholder="Search item or code…" value={q} onChange={e => setQ(e.target.value)} />
          <select className={sel} value={cat} onChange={e => setCat(e.target.value)}>{categories.map(c => <option key={c}>{c}</option>)}</select>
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
            <div className="flex flex-wrap items-center gap-3 text-sm">
              <label className="flex items-center gap-1"><input type="checkbox" checked={nf.all} onChange={e => setNf({ ...nf, all: e.target.checked })} /> All programs</label>
              {!nf.all && PROGRAMS.map(p => (
                <label key={p} className="flex items-center gap-1"><input type="checkbox" checked={nf.progs.includes(p)}
                  onChange={e => setNf({ ...nf, progs: e.target.checked ? [...nf.progs, p] : nf.progs.filter(x => x !== p) })} /> {p}</label>))}
              <select className={`${sel} ml-auto`} value={nf.condition} onChange={e => setNf({ ...nf, condition: e.target.value })}>
                {['good', 'fair', 'damaged'].map(c => <option key={c}>{c}</option>)}</select>
            </div>
            {fieldErr('progs')}
            <div className="flex items-center gap-3">
              <button disabled={saving} onClick={addItems} className="bg-amber-400 hover:bg-amber-500 disabled:opacity-60 text-teal-900 font-bold rounded-lg px-5 py-2">{saving ? 'Saving…' : 'Save item'}</button>
              {preview && <p className="text-sm text-stone-700">Codes to be created: <span className="font-mono font-semibold">{preview}</span></p>}
            </div>
          </div>)}

        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead><tr className="text-left text-stone-500 border-b"><th className="py-2">Category</th><th>Item</th><th>For programs</th><th className="text-right">Available</th></tr></thead>
            <tbody>
              {groups.map(g => (
                <Fragment key={g.name}>
                  <tr className="border-b cursor-pointer hover:bg-amber-50/60" onClick={() => toggle(g.name)}>
                    <td className="py-2 text-stone-600">{g.cat}</td>
                    <td className="font-medium">{open.has(g.name) ? '▾' : '▸'} {g.name} <span className="text-xs font-mono text-stone-500">{g.units[0].code} – {g.units[g.units.length - 1].code}</span></td>
                    <td className="text-stone-600">{g.programs}</td>
                    <td className="text-right"><span className={`rounded-full px-2 py-0.5 text-xs font-semibold ${g.available === 0 ? 'bg-rose-100 text-rose-700' : 'bg-emerald-100 text-emerald-700'}`}>{g.available} / {g.units.length}</span></td>
                  </tr>
                  {open.has(g.name) && (
                    <tr className="border-b bg-stone-50"><td colSpan={4} className="py-2 px-2">
                      <div className="flex flex-wrap gap-1.5">
                        {g.units.map(u => (
                          <span key={u.id} title={`${u.status}, condition: ${u.condition}`} className={`font-mono text-xs rounded px-2 py-1 ${chipColor(u.status)}`}>
                            {u.code}<button className="ml-1.5 text-rose-600 hover:text-rose-800" title="Delete this unit" onClick={() => remove(u)}>✕</button>
                          </span>))}
                      </div>
                    </td></tr>)}
                </Fragment>))}
              {groups.length === 0 && <tr><td colSpan={4} className="py-6 text-center text-stone-500">No items match your search.</td></tr>}
            </tbody>
          </table>
        </div>
        <p className="text-xs text-stone-500 mt-2">{groups.length} item types shown. Click a row to see every unit code (green = available, blue = borrowed, red = maintenance or missing).</p>
      </section>
    </div>)
}