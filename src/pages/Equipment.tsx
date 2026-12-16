import { useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { supabase } from '../lib/supabase'
import { useLive } from '../live'
import { useCart } from '../cart'
import { useAuth } from '../auth'
import { Category, Equipment, minutesLabel } from '../types'

const field = 'w-full border border-stone-300 rounded-xl px-3 py-2.5 bg-white focus:outline-none focus:ring-2 focus:ring-amber-400'

export default function EquipmentPage() {
  const { cart, add } = useCart()
  const { profile } = useAuth()
  const myProg = profile?.program ?? ''
  const [items, setItems] = useState<Equipment[]>([])
  const [cats, setCats] = useState<Category[]>([])
  const [q, setQ] = useState('')
  const [cat, setCat] = useState('All')

  const load = async () => {
    const { data } = await supabase.from('equipment').select('*, categories(name)').order('name').range(0, 1999)
    setItems((data as Equipment[]) ?? [])
    const c = await supabase.from('categories').select('*').order('name'); setCats(c.data ?? [])
  }
  useLive(load, ['equipment'])

  const groups = useMemo(() => {
    const m = new Map<string, { name: string; cat: string; programs: string; minutes: number; total: number; free: Equipment[] }>()
    for (const i of items) {
      const progs: string = (i as any).programs ?? 'All programs'
      if (!(progs.includes('All') || (myProg && progs.includes(myProg)))) continue
      const c = i.categories?.name ?? 'Others'
      if (cat !== 'All' && c !== cat) continue
      if (q && !i.name.toLowerCase().includes(q.toLowerCase())) continue
      const key = `${i.name}|${progs}`
      const g = m.get(key) ?? { name: i.name, cat: c, programs: progs, minutes: cats.find(x => x.id === i.category_id)?.borrow_minutes ?? 60, total: 0, free: [] }
      g.total++; if (i.status === 'available') g.free.push(i)
      m.set(key, g)
    }
    return [...m.entries()].map(([key, g]) => ({ key, ...g })).sort((a, b) => a.name.localeCompare(b.name))
  }, [items, cats, q, cat, myProg])

  const inCart = (id: number) => cart.some(c => c.id === id)

  return (
    <div className="space-y-4">
      <div className="rounded-2xl bg-gradient-to-r from-sky-500 to-indigo-600 text-white p-5 flex flex-wrap items-center justify-between gap-2 shadow">
        <div>
          <h1 className="text-2xl font-extrabold">Browse equipment</h1>
          {myProg && <p className="text-sm text-white/90">Showing items for all students and for {myProg}</p>}
        </div>
        <Link to="/" className="bg-white text-indigo-700 rounded-full px-4 py-1.5 text-sm font-medium">← Back to Home</Link>
      </div>
      <div className="grid sm:grid-cols-2 gap-2">
        <input className={field} placeholder="Search equipment…" value={q} onChange={e => setQ(e.target.value)} />
        <select className={field} value={cat} onChange={e => setCat(e.target.value)}>
          {['All', ...cats.map(c => c.name)].map(c => <option key={c}>{c}</option>)}
        </select>
      </div>
      <ul className="grid gap-3 sm:grid-cols-2">
        {groups.map(g => {
          const next = g.free.find(u => !inCart(u.id))
          const mine = g.free.filter(u => inCart(u.id)).length
          return (
            <li key={g.key} className="bg-white/95 border border-stone-200 rounded-2xl shadow p-4 flex flex-col gap-2">
              <div className="flex items-start gap-2">
                <p className="font-semibold text-teal-900 mr-auto">{g.name}</p>
                <span className={`rounded-full px-2 py-0.5 text-xs font-semibold whitespace-nowrap ${g.free.length ? 'bg-emerald-100 text-emerald-700' : 'bg-rose-100 text-rose-700'}`}>
                  {g.free.length ? `${g.free.length} available` : 'None available'}
                </span>
              </div>
              <p className="text-xs text-stone-500">{g.cat} · keep for {minutesLabel(g.minutes)}</p>
              <span className={`self-start rounded-full px-2 py-0.5 text-xs font-semibold ${g.programs.includes('All') ? 'bg-sky-100 text-sky-800' : 'bg-violet-100 text-violet-800'}`}>
                {g.programs.includes('All') ? 'For all students' : g.programs}
              </span>
              <button
                disabled={!next}
                className="mt-1 w-full bg-amber-300 hover:bg-amber-400 disabled:bg-stone-300 disabled:text-stone-500 text-teal-900 rounded-xl py-2.5 font-semibold"
                onClick={() => next && add({ id: next.id, name: next.name, code: (next as any).code ?? '' })}>
                {!g.free.length ? 'Not available now' : !next ? 'All added to cart' : '🛒 Add to cart'}
              </button>
              {mine > 0 && <p className="text-xs text-teal-800">{mine} in your cart</p>}
            </li>)
        })}
      </ul>
      {groups.length === 0 && <p className="text-stone-500 text-sm">No equipment matches your search.</p>}
    </div>)
}