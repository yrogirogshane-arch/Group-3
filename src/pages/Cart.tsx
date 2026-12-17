import { useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { supabase } from '../lib/supabase'
import { useAuth } from '../auth'
import { useCart } from '../cart'

const primary = 'bg-teal-700 hover:bg-teal-800 disabled:opacity-50 text-white rounded-lg px-4 py-2 text-sm font-semibold'

export default function Cart() {
  const { profile } = useAuth()
  const { cart, remove, clear } = useCart()
  const go = useNavigate()
  const [purpose, setPurpose] = useState('')
  const [busy, setBusy] = useState(false)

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
      <div className="rounded-2xl bg-gradient-to-r from-sky-500 to-indigo-600 text-white p-5 shadow">
        <h1 className="text-2xl font-extrabold">🛒 My cart</h1>
      </div>

      <div className="bg-white/95 rounded-2xl shadow border border-stone-200 p-4 space-y-3">
        <p className="font-semibold text-teal-900">Items to borrow ({cart.length})</p>
        {cart.length === 0 && <p className="text-sm text-stone-500">Your cart is empty. <Link to="/equipment" className="underline text-teal-800">Browse equipment</Link> to add items.</p>}
        <ul className="space-y-2">
          {cart.map(c => (
            <li key={c.id} className="flex items-center gap-2 border rounded-lg px-3 py-2">
              <span className="mr-auto text-sm">{c.name}</span>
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
    </div>
  )
}