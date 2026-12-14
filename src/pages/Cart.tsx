import { useEffect, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { supabase } from '../lib/supabase'
import { useAuth } from '../auth'
import { useCart } from '../cart'

type Item = { id: number; name: string; code: string; status: string }

const primary = 'bg-teal-700 hover:bg-teal-800 disabled:opacity-50 text-white rounded-lg px-4 py-2 text-sm font-semibold'

export default function Cart() {
  const { profile } = useAuth()
  const { cart, add, remove, clear } = useCart()
  const go = useNavigate()
  const [items, setItems] = useState<Item[]>([])
  const [q, setQ] = useState('')
  const [purpose, setPurpose] = useState('')
  const [busy, setBusy] = useState(false)

  useEffect(() => {
    const load = async () => {
      const { data } = await supabase.from('equipment').select('id,name,code,status').eq('status', 'available').order('name')
      setItems((data as Item[]) ?? [])
    }
    load()
    const t = setInterval(load, 10000)
    return () => clearInterval(t)
  }, [])

  const inCart = (id: number) => cart.some(c => c.id === id)
  const shown = items
    .filter(i => !inCart(i.id))
    .filter(i => (i.name + ' ' + i.code).toLowerCase().includes(q.toLowerCase()))
    .slice(0, 40)

  const submit = async () => {
    if (!profile || cart.length === 0) return
    setBusy(true)
    const rows = cart.map(c => ({
      equipment_id: c.id,
      borrower_id: profile.id,
      status: 'pending',
      purpose: purpose.trim() || 'Borrow',
    }))
    const { error } = await supabase.from('borrow_requests').insert(rows)
    setBusy(false)
    if (error) { alert('Could not send your requests: ' + error.message); return }
    clear()
    go('/requests')
  }

  return (
    <div className="space-y-4">
      <div className="rounded-2xl bg-gradient-to-r from-sky-500 to-indigo-600 text-white p-5 flex flex-wrap items-center justify-between gap-2 shadow">
        <h1 className="text-2xl font-extrabold">🛒 My cart</h1>
        <Link to="/" className="bg-white text-indigo-700 rounded-full px-4 py-1.5 text-sm font-medium">← Back to Home</Link>
      </div>

      {/* THE CART */}
      <div className="bg-white/95 rounded-2xl shadow border border-stone-200 p-4 space-y-3">
        <p className="font-semibold text-teal-900">Items to borrow ({cart.length})</p>
        {cart.length === 0 && <p className="text-sm text-stone-500">Your cart is empty. Add items from the list below.</p>}
        <ul className="space-y-2">
          {cart.map(c => (
            <li key={c.id} className="flex items-center gap-2 border rounded-lg px-3 py-2">
              <span className="mr-auto text-sm">{c.name} <span className="text-stone-500">({c.code})</span></span>
              <button className="text-xs text-rose-600 underline" onClick={() => remove(c.id)}>Remove</button>
            </li>))}
        </ul>
        {cart.length > 0 && (
          <>
            <input
              className="w-full border border-stone-300 rounded-lg px-3 py-2 text-sm"
              placeholder="Purpose (example: Thesis project)"
              value={purpose}
              onChange={e => setPurpose(e.target.value)}
            />
            <div className="flex gap-2">
              <button className={primary} disabled={busy} onClick={submit}>
                {busy ? 'Sending…' : `Request all ${cart.length} item(s)`}
              </button>
              <button className="text-sm underline text-stone-600" onClick={clear}>Empty cart</button>
            </div>
          </>
        )}
      </div>

      {/* AVAILABLE ITEMS */}
      <div className="bg-white/95 rounded-2xl shadow border border-stone-200 p-4 space-y-3">
        <p className="font-semibold text-teal-900">Available equipment</p>
        <input
          className="w-full border border-stone-300 rounded-lg px-3 py-2 text-sm"
          placeholder="Search by name or code"
          value={q}
          onChange={e => setQ(e.target.value)}
        />
        {shown.length === 0 && <p className="text-sm text-stone-500">No matching items.</p>}
        <ul className="grid gap-2 sm:grid-cols-2">
          {shown.map(i => (
            <li key={i.id} className="flex items-center gap-2 border rounded-lg px-3 py-2">
              <span className="mr-auto text-sm">{i.name} <span className="text-stone-500">({i.code})</span></span>
              <button className="bg-amber-300 hover:bg-amber-400 text-teal-900 rounded-full px-3 py-1 text-xs font-semibold" onClick={() => add({ id: i.id, name: i.name, code: i.code })}>
                + Add
              </button>
            </li>))}
        </ul>
      </div>
    </div>
  )
}