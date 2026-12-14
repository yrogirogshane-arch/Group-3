import { createContext, ReactNode, useContext, useState } from 'react'

export type CartItem = { id: number; name: string; code: string }
type Ctx = {
  cart: CartItem[]
  add: (i: CartItem) => void
  remove: (id: number) => void
  clear: () => void
}

const CartCtx = createContext<Ctx>({ cart: [], add: () => {}, remove: () => {}, clear: () => {} })
export const useCart = () => useContext(CartCtx)

export function CartProvider({ children }: { children: ReactNode }) {
  const [cart, setCart] = useState<CartItem[]>([])
  const add = (i: CartItem) => setCart(c => (c.some(x => x.id === i.id) ? c : [...c, i]))
  const remove = (id: number) => setCart(c => c.filter(x => x.id !== id))
  const clear = () => setCart([])
  return <CartCtx.Provider value={{ cart, add, remove, clear }}>{children}</CartCtx.Provider>
}