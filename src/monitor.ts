import { supabase } from './lib/supabase'

export const PROGRAMS = [
  'BS Information Technology', 'BS Mechatronics', 'BS Computer Engineering', 'BS Electrical Engineering',
  'BIT - Computer Technology', 'BIT - Drafting Technology', 'BIT - Electrical Technology', 'BIT - Electronics Technology',
]
export const ALL = 'All programs'

// An admin sees items for ALL students plus items of THEIR OWN program.
// (If an admin account has no program saved, it sees everything.)
export const inScope = (programs: string | null | undefined, myProg: string) => {
  const t = programs ?? ALL
  return !myProg || t.includes('All') || t.includes(myProg)
}

export const sendOverdueNotice = (userId: string, itemName: string, code: string) =>
  supabase.from('notifications').insert({
    user_id: userId,
    title: 'Overdue item: please return it',
    body: `${itemName} (${code}) is overdue. Please return it to the admin right away.`,
    link: '/requests',
  })