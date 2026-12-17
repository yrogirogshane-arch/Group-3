import { useState } from 'react'
import { supabase } from './lib/supabase'
import { useAuth } from './auth'
import { useLive } from './live'

export const ALL = 'All programs'

export const PROGRAM_LIST = [
  { key: 'BSIT', label: 'BS Information Technology', alias: ['bsit', 'bs information technology', 'information technology'] },
  { key: 'BSMX', label: 'BS Mechatronics', alias: ['bsmx', 'bs mechatronics', 'mechatronics'] },
  { key: 'BSCpE', label: 'BS Computer Engineering', alias: ['bscpe', 'bs computer engineering', 'computer engineering'] },
  { key: 'BSEE', label: 'BS Electrical Engineering', alias: ['bsee', 'bs electrical engineering', 'electrical engineering'] },
  { key: 'BIT CompTech', label: 'BIT - Computer Technology', alias: ['bit comptech', 'bit - computer technology', 'bit computer technology', 'computer technology'] },
  { key: 'BIT Drafting', label: 'BIT - Drafting Technology', alias: ['bit drafting', 'bit - drafting technology', 'bit drafting technology', 'drafting technology'] },
  { key: 'BIT Electrical', label: 'BIT - Electrical Technology', alias: ['bit electrical', 'bit - electrical technology', 'bit electrical technology', 'electrical technology'] },
  { key: 'BIT Electronics', label: 'BIT - Electronics Technology', alias: ['bit electronics', 'bit - electronics technology', 'bit electronics technology', 'electronics technology'] },
]

const norm = (s: string) => s.toLowerCase().replace(/\s+/g, ' ').trim()

// "BS Information Technology" and "BSIT" both become "BSIT"
export const canon = (s?: string | null) => {
  const t = norm(s ?? '')
  if (!t) return ''
  const p = PROGRAM_LIST.find(x => x.alias.includes(t))
  return p ? p.key : (s ?? '').trim()
}
export const labelOf = (key: string) =>
  key === 'ALL' ? 'All students (shared equipment)' : PROGRAM_LIST.find(p => p.key === key)?.label ?? key

export const programKeys = (programs?: string | null): string[] => {
  const t = programs ?? ALL
  if (/\ball\b/i.test(t)) return ['ALL']
  return t.split(',').map(x => canon(x)).filter(Boolean)
}

// Admin sees equipment for ALL students + equipment of THEIR program.
export const inScope = (programs: string | null | undefined, myProg: string) => {
  if (!myProg) return true
  const k = programKeys(programs)
  return k.includes('ALL') || k.includes(canon(myProg))
}
export const inGroup = (programs: string | null | undefined, group: string) => {
  const k = programKeys(programs)
  return group === 'ALL' ? k.includes('ALL') : !k.includes('ALL') && k.includes(group)
}
export const groupsFor = (myProg: string, all: (string | null | undefined)[]) => {
  if (myProg) return ['ALL', canon(myProg)]
  const set = new Set<string>()
  all.forEach(p => programKeys(p).forEach(k => { if (k !== 'ALL') set.add(k) }))
  return ['ALL', ...[...set].sort()]
}

export const stKey = (s?: string | null) => (s ?? '').replace(/[\s_-]/g, '').toLowerCase()
export const isReturnReq = (s?: string | null) => stKey(s) === 'returnrequested'

export const lateBy = (due_at: string | null, due_date: string | null) => {
  const due = due_at ? new Date(due_at) : due_date ? new Date(due_date + 'T23:59:59') : null
  if (!due) return ''
  const m = Math.max(0, Math.floor((Date.now() - due.getTime()) / 60000))
  const d = Math.floor(m / 1440), h = Math.floor((m % 1440) / 60), mm = m % 60
  return d ? `${d}d ${h}h` : h ? `${h}h ${mm}m` : `${mm} min`
}

export const notifyStudent = (user_id: string, title: string, body: string, link = '/requests') =>
  supabase.from('notifications').insert({ user_id, title, body, link })

export const sendOverdueNotice = (userId: string, itemName: string, _code?: string) =>
  notifyStudent(userId, 'Overdue item: please return it',
    `${itemName} is overdue. Please return it to the admin right away.`)

export const sendItemNotice = (userId: string, itemName: string, status: string) =>
  status === 'missing'
    ? notifyStudent(userId, 'Missing item', `${itemName} is reported missing. Please see the admin.`)
    : notifyStudent(userId, 'Item is under maintenance', `${itemName} is under maintenance. Please see the admin if you have questions.`)

// Red number on the admin "Requests & returns" tab
export function useStaffActionCount() {
  const { profile } = useAuth()
  const myProg = profile?.program ?? ''
  const staff = !!profile && profile.role !== 'student'
  const [n, setN] = useState(0)
  const load = async () => {
    if (!staff) return
    const { data } = await supabase.from('borrow_requests').select('status,equipment(programs)')
    setN(((data ?? []) as any[]).filter(r =>
      (r.status === 'pending' || isReturnReq(r.status)) && inScope(r.equipment?.programs, myProg)).length)
  }
  useLive(load, ['borrow_requests'], [], 5000)
  return n
}