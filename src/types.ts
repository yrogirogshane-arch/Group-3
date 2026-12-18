export interface Profile { id: string; full_name: string; student_id: string | null; program: string | null; year_section: string | null; role: 'admin' | 'staff' | 'student'; approved: boolean }
export interface Category { id: number; name: string; borrow_minutes?: number; borrow_seconds?: number | null }
export interface Equipment { id: number; code: string; name: string; category_id: number | null; condition: string; status: string; categories?: { name: string } | null }
export interface BorrowRequest {
  id: number; equipment_id: number; borrower_id: string; purpose: string | null; status: string; due_date: string; due_at: string | null
  date_requested: string; date_borrowed: string | null; date_returned: string | null; return_condition: string | null
  equipment?: { name: string; code: string }; profiles?: { full_name: string; student_id: string | null }
}

export const todayLocal = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}` }

// Overdue = borrowed and the exact due time has passed (old rows without a due time fall back to the date).
export const isLate = (status: string, due_at?: string | null, due_date?: string | null) => {
  if (status !== 'borrowed') return false
  if (due_at) return new Date(due_at).getTime() < Date.now()
  return !!due_date && due_date < todayLocal()
}
export const isOverdue = (r: BorrowRequest) => isLate(r.status, r.due_at, r.due_date)

export const fmtDue = (due_at?: string | null, due_date?: string | null) =>
  due_at ? new Date(due_at).toLocaleString([], { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' }) : (due_date || '—')

export const minutesLabel = (m: number) =>
  m < 60 ? `${m} min`
  : m % 1440 === 0 ? `${m / 1440} day${m === 1440 ? '' : 's'}`
  : m % 60 === 0 ? `${m / 60} hour${m === 60 ? '' : 's'}`
  : `${Math.floor(m / 60)} h ${m % 60} min`

// Label for a borrow time given in SECONDS (10 sec up to 1 week and beyond).
export const secondsLabel = (s: number) =>
  s < 60 ? `${s} sec`
  : s % 604800 === 0 ? `${s / 604800} week${s === 604800 ? '' : 's'}`
  : s % 86400 === 0 ? `${s / 86400} day${s === 86400 ? '' : 's'}`
  : s % 3600 === 0 ? `${s / 3600} hour${s === 3600 ? '' : 's'}`
  : s % 60 === 0 ? `${s / 60} min`
  : s < 3600 ? `${Math.floor(s / 60)} min ${s % 60} sec`
  : `${Math.floor(s / 3600)} h ${Math.floor((s % 3600) / 60)} min`