import { useMemo, useState } from 'react'
import { supabase } from '../lib/supabase'
import { useLive } from '../live'
import { useCart } from '../cart'
import { useAuth } from '../auth'
import { Category, Equipment, minutesLabel } from '../types'
import { canon, programKeys } from '../monitor'

<<<<<<< HEAD
export default function EquipmentPage() {
  const { cart, add, remove } = useCart()
=======
const field = 'w-64 max-w-full border border-stone-300 rounded-lg px-3 py-2 text-sm bg-white focus:outline-none focus:ring-2 focus:ring-amber-400'

export default function EquipmentPage() {
  const { cart, add } = useCart()
  const { profile } = useAuth()
  const myProg = profile?.program ?? ''
>>>>>>> 6e1b031f805ae36f62c3dc9789ef198b9b67158e
  const [items, setItems] = useState<Equipment[]>([])
  const [cats, setCats] = useState<Category[]>([])
  const [cat, setCat] = useState('All')
  const [drawer, setDrawer] = useState(false)

  const load = async () => {
    const { data } = await supabase.from('equipment').select('*, categories(name)').order('name').range(0, 1999)
    setItems((data as Equipment[]) ?? [])
    const c = await supabase.from('categories').select('*').order('name'); setCats(c.data ?? [])
  }
  useLive(load, ['equipment'])

  const groups = useMemo(() => {
<<<<<<< HEAD
    const m = new Map<string, { name: string; cat: string; minutes: number; free: Equipment[] }>()
=======
    const m = new Map<string, { name: string; cat: string; programs: string; minutes: number; free: Equipment[] }>()
>>>>>>> 6e1b031f805ae36f62c3dc9789ef198b9b67158e
    for (const i of items) {
      if (i.status !== 'available') continue
      const progs: string = (i as any).programs ?? 'All programs'
      const keys = programKeys(progs)
      if (!(keys.includes('ALL') || (myProg && keys.includes(canon(myProg))))) continue
      const c = i.categories?.name ?? 'Others'
      if (cat !== 'All' && c !== cat) continue
<<<<<<< HEAD
      if (q && !i.name.toLowerCase().includes(q.toLowerCase())) continue
      const g = m.get(i.name) ?? { name: i.name, cat: c, minutes: cats.find(x => x.id === i.category_id)?.borrow_minutes ?? 60, free: [] }
      if (i.status === 'available') g.free.push(i)
      m.set(i.name, g)
=======
      const key = `${i.name}|${progs}`
      const g = m.get(key) ?? { name: i.name, cat: c, programs: progs, minutes: cats.find(x => x.id === i.category_id)?.borrow_minutes ?? 60, free: [] }
      g.free.push(i)
      m.set(key, g)
>>>>>>> 6e1b031f805ae36f62c3dc9789ef198b9b67158e
    }
    return [...m.entries()].map(([key, g]) => ({ key, ...g })).sort((a, b) => a.name.localeCompare(b.name))
  }, [items, cats, cat, myProg])

  const inCart = (id: number) => cart.some(c => c.id === id)

  const CartPanel = () => (
    <div className="bg-white border border-stone-200 rounded-2xl shadow p-4 flex flex-col gap-3">
      <div className="flex items-center">
        <h2 className="font-bold text-teal-900 mr-auto">🛒 My cart</h2>
        <span className="text-sm text-stone-500">{cart.length} item{cart.length === 1 ? '' : 's'}</span>
        <button className="lg:hidden ml-3 text-stone-500 text-xl leading-none" onClick={() => setDrawer(false)} aria-label="Close cart">✕</button>
      </div>
      {cart.length === 0
        ? <p className="text-sm text-stone-500 py-6 text-center">Your cart is empty.<br />Add items to borrow them.</p>
        : <ul className="divide-y max-h-[50vh] overflow-y-auto">
            {cart.map(c => (
              <li key={c.id} className="flex items-center gap-2 py-2 text-sm">
                <div className="mr-auto min-w-0">
                  <p className="font-medium text-stone-800 truncate">{c.name}</p>
                  <p className="font-mono text-xs text-stone-500">{c.code}</p>
                </div>
                <button onClick={() => remove(c.id)} className="text-rose-600 hover:text-rose-700 text-xs font-semibold">Remove</button>
              </li>))}
          </ul>}
      <Link to="/cart" onClick={() => setDrawer(false)}
        className={`text-center rounded-xl py-2.5 font-semibold ${cart.length ? 'bg-teal-700 hover:bg-teal-800 text-white' : 'bg-stone-200 text-stone-400 pointer-events-none'}`}>
        Checkout
      </Link>
    </div>
  )

  return (
    <div className="space-y-4">
<<<<<<< HEAD
      <h1 className="text-2xl font-extrabold text-teal-900">Browse equipment</h1>

      <input className="w-full border border-stone-300 rounded-xl px-4 py-2.5 bg-white focus:outline-none focus:ring-2 focus:ring-amber-400"
        placeholder="🔍 Search equipment…" value={q} onChange={e => setQ(e.target.value)} />

      <div className="flex gap-2 overflow-x-auto pb-1">
        {['All', ...cats.map(c => c.name)].map(c => (
          <button key={c} onClick={() => setCat(c)}
            className={`whitespace-nowrap rounded-full px-3.5 py-1.5 text-sm font-medium border ${cat === c ? 'bg-teal-700 border-teal-700 text-white' : 'bg-white border-stone-300 text-stone-700 hover:bg-teal-50'}`}>
            {c}
          </button>))}
      </div>

      <div className="grid lg:grid-cols-[1fr_18rem] gap-4 items-start">
        <ul className="bg-white/95 border border-stone-200 rounded-2xl shadow divide-y overflow-hidden">
          {groups.map(g => {
            const mine = g.free.filter(u => inCart(u.id))
            const next = g.free.find(u => !inCart(u.id))
            return (
              <li key={g.name} className="flex items-center gap-3 px-4 py-3">
                <div className="mr-auto min-w-0">
                  <p className="font-semibold text-teal-900 truncate">{g.name}</p>
                  <p className="text-xs text-stone-500">{g.cat} · keep for {minutesLabel(g.minutes)}</p>
                  <p className={`text-xs font-semibold mt-0.5 ${g.free.length ? 'text-emerald-700' : 'text-rose-600'}`}>
                    {g.free.length ? `${g.free.length} available` : 'Out of stock'}
                  </p>
                </div>
                {mine.length === 0
                  ? <button disabled={!next} onClick={() => next && add({ id: next.id, name: next.name, code: (next as any).code ?? '' })}
                      className="shrink-0 bg-amber-300 hover:bg-amber-400 disabled:bg-stone-200 disabled:text-stone-400 text-teal-900 rounded-lg px-4 py-2 text-sm font-semibold">
                      Add
                    </button>
                  : <div className="shrink-0 flex items-center border border-teal-700 rounded-lg overflow-hidden text-teal-900 font-semibold">
                      <button className="px-3 py-1.5 hover:bg-teal-50" onClick={() => remove(mine[mine.length - 1].id)} aria-label="Remove one">−</button>
                      <span className="px-2 min-w-[1.5rem] text-center">{mine.length}</span>
                      <button disabled={!next} className="px-3 py-1.5 hover:bg-teal-50 disabled:text-stone-300"
                        onClick={() => next && add({ id: next.id, name: next.name, code: (next as any).code ?? '' })} aria-label="Add one">+</button>
                    </div>}
              </li>)
          })}
          {groups.length === 0 && <li className="p-6 text-center text-stone-500 text-sm">No equipment matches your search.</li>}
        </ul>

        {/* Desktop: cart sits on the side, like an online shop */}
        <aside className="hidden lg:block sticky top-4"><CartPanel /></aside>
      </div>

      {/* Mobile: floating cart button + slide-in panel */}
      <button onClick={() => setDrawer(true)} aria-label="Open cart"
        className="lg:hidden fixed right-4 bottom-24 z-30 w-14 h-14 rounded-full bg-teal-700 text-white text-2xl shadow-xl flex items-center justify-center">
        🛒
        {cart.length > 0 && <span className="absolute -top-1 -right-1 bg-rose-500 text-xs font-bold rounded-full min-w-[20px] h-5 px-1 flex items-center justify-center">{cart.length}</span>}
      </button>
      {drawer && (
        <div className="lg:hidden fixed inset-0 z-40 bg-black/40 flex justify-end" onClick={() => setDrawer(false)}>
          <div className="w-80 max-w-[90vw] h-full bg-stone-50 p-3 overflow-y-auto" onClick={e => e.stopPropagation()}><CartPanel /></div>
        </div>)}
=======
      <div className="rounded-2xl bg-gradient-to-r from-sky-500 to-indigo-600 text-white p-5 shadow">
        <h1 className="text-2xl font-extrabold">Browse equipment</h1>
        {myProg && <p className="text-sm text-white/90">Showing items for all students and for {myProg}</p>}
      </div>
      <select className={field} value={cat} onChange={e => setCat(e.target.value)}>
        {['All', ...cats.map(c => c.name)].map(c => <option key={c}>{c}</option>)}
      </select>
      <ul className="grid gap-3 sm:grid-cols-2">
        {groups.map(g => {
          const next = g.free.find(u => !inCart(u.id))
          const mine = g.free.filter(u => inCart(u.id)).length
          return (
            <li key={g.key} className="bg-white/95 border border-stone-200 rounded-2xl shadow p-4 flex flex-col gap-2">
              <div className="flex items-start gap-2">
                <p className="font-semibold text-teal-900 mr-auto">{g.name}</p>
                <span className="rounded-full px-2 py-0.5 text-xs font-semibold whitespace-nowrap bg-emerald-100 text-emerald-700">{g.free.length} available</span>
              </div>
              <p className="text-xs text-stone-500">{g.cat} · keep for {minutesLabel(g.minutes)}</p>
              <span className={`self-start rounded-full px-2 py-0.5 text-xs font-semibold ${g.programs.includes('All') ? 'bg-sky-100 text-sky-800' : 'bg-violet-100 text-violet-800'}`}>
                {g.programs.includes('All') ? 'For all students' : g.programs}
              </span>
              <button
                disabled={!next}
                className="mt-1 self-start bg-amber-300 hover:bg-amber-400 disabled:bg-stone-300 disabled:text-stone-500 text-teal-900 rounded-lg px-4 py-2 text-sm font-semibold"
                onClick={() => next && add({ id: next.id, name: next.name, code: '' })}>
                {!next ? 'All added to cart' : '🛒 Add to cart'}
              </button>
              {mine > 0 && <p className="text-xs text-teal-800">{mine} in your cart</p>}
            </li>)
        })}
      </ul>
      {groups.length === 0 && <p className="text-stone-500 text-sm">No available equipment in this category.</p>}
>>>>>>> 6e1b031f805ae36f62c3dc9789ef198b9b67158e
    </div>)
}