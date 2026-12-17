import { useEffect, useState } from 'react'
import { Navigate, NavLink, Route, Routes, useLocation, useNavigate } from 'react-router-dom'
import { useAuth } from './auth'
import { supabase } from './lib/supabase'
import { NotifyProvider, useNotify } from './notify'
import TechBackground from './components/TechBackground'
import Login from './pages/Login'
import Dashboard from './pages/Dashboard'
import AdminDashboard from './pages/AdminDashboard'
import AdminEquipment from './pages/AdminEquipment'
import AdminList from './pages/AdminList'
import EquipmentPage from './pages/Equipment'
import Requests from './pages/Requests'
import ListPage from './pages/ListPage'
import StudentApprovals from './pages/StudentsApprovals'
import { CartProvider, useCart } from './cart'
import Cart from './pages/Cart'

const when = (iso: string) => new Date(iso).toLocaleString([], { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' })

function Badge({ n }: { n: number }) {
  if (n <= 0) return null
  return <span className="absolute -top-1.5 -right-2.5 bg-rose-500 text-white text-[10px] font-bold rounded-full min-w-[18px] h-[18px] flex items-center justify-center px-1 shadow">{n > 99 ? '99+' : n}</span>
}

function Shell() {
  const { profile } = useAuth()
    const { notes, unread, unreadFor, pendingStudents, markRead } = useNotify()
  const { cart } = useCart()
  const { pathname } = useLocation()
  const go = useNavigate()
  const [bell, setBell] = useState(false)
  const staff = profile?.role !== 'student'

  useEffect(() => { setBell(false) }, [pathname])

  const bottom = staff
    ? [{ to: '/requests', icon: '📋', label: 'Requests & returns', n: unreadFor('/requests') },
       { to: '/approvals', icon: '✅', label: 'Student approvals', n: pendingStudents },
       { to: '/equipment', icon: '🧰', label: 'Equipment', n: 0 }]
    : [{ to: '/equipment', icon: '🔍', label: 'Browse equipment', n: 0 },
       { to: '/cart', icon: '🛒', label: 'Cart', n: cart.length },
       { to: '/requests', icon: '📋', label: 'My requests', n: unreadFor('/requests') }]
  const pill = ({ isActive }: { isActive: boolean }) =>
    `px-3 sm:px-4 py-2 rounded-full font-medium text-sm ${isActive ? 'bg-amber-300 text-teal-900' : 'text-white hover:bg-white/20'}`
  const tab = ({ isActive }: { isActive: boolean }) =>
    `flex flex-col items-center flex-1 px-2 py-1.5 rounded-xl text-[11px] sm:text-xs font-semibold text-center leading-tight ${isActive ? 'bg-amber-300 text-teal-900' : 'text-teal-900 hover:bg-teal-50'}`

  return (
    <div className="relative min-h-screen bg-gradient-to-b from-amber-50 to-cyan-100 text-stone-900">
      <TechBackground />
      <header className="relative z-30 bg-gradient-to-r from-teal-700 via-cyan-700 to-indigo-800 px-3 sm:px-4 py-3 flex items-center gap-2 sm:gap-3 shadow">
        <span className="text-base sm:text-xl font-extrabold text-white">EquipTrack</span>
        <NavLink to="/" end className={pill}>🏠 Home</NavLink>
        
<div className="ml-auto text-sm text-white flex items-center gap-2 sm:gap-3">
  <div className="relative">
    <button
      onClick={() => setBell(!bell)}
      aria-label="Notifications"
      className={`relative bg-white/20 hover:bg-white/30 rounded-full w-9 h-9 ${unread > 0 ? 'animate-pulse' : ''}`}
    >
      🔔<Badge n={unread} />
    </button>

    {bell && (
      <>
        <div
          className="fixed inset-0 z-30"
          onClick={() => setBell(false)}
        />

        <div className="absolute right-0 mt-2 w-80 max-w-[85vw] bg-white text-stone-900 rounded-xl shadow-2xl overflow-hidden z-40">
          <div className="flex items-center px-3 py-2 border-b">
            <b className="mr-auto text-teal-900">Notifications</b>
            {unread > 0 && (
              <button
                className="text-xs underline text-teal-800"
                onClick={() => markRead()}
              >
                Mark all read
              </button>
            )}
          </div>

          <ul className="max-h-80 overflow-y-auto divide-y text-sm">
            {notes.slice(0, 10).map(n => (
              <li key={n.id}>
                <button
                  className={`w-full text-left px-3 py-2 hover:bg-amber-50 ${n.read ? '' : 'bg-amber-50/70'}`}
                  onClick={() => {
                    if (n.link) {
                      markRead(n.link)
                      go(n.link)
                    }
                    setBell(false)
                  }}
                >
                  <p className="font-semibold">
                    {n.read ? '' : '● '}{n.title}
                  </p>
                  {n.body && (
                    <p className="text-xs text-stone-600">{n.body}</p>
                  )}
                  <p className="text-[11px] text-stone-400 mt-0.5">
                    {when(n.created_at)}
                  </p>
                </button>
              </li>
            ))}

            {notes.length === 0 && (
              <li className="px-3 py-4 text-stone-500">
                No notifications yet.
              </li>
            )}
          </ul>
        </div>
      </>
    )}
  </div>

  <span className="hidden sm:inline">
    {profile?.full_name}
    <span className="bg-white/25 rounded-full px-2 py-0.5 text-xs">
      {profile?.role}
    </span>
  </span>

  <button
    className="bg-rose-500 hover:bg-rose-600 rounded-full px-3 py-1.5 text-sm"
    onClick={() => supabase.auth.signOut()}
  >
    Log out
  </button>
</div>

      </header>

      <main className="relative z-10 max-w-5xl mx-auto p-3 sm:p-4 pb-32">
        <Routes>
          <Route path="/" element={staff ? <AdminDashboard /> : <Dashboard />} />
          <Route path="/list/:kind" element={staff ? <AdminList /> : <ListPage />} />

          <Route path="/equipment" element={staff ? <AdminEquipment /> : <EquipmentPage />} />
          <Route path="/requests" element={<Requests />} />
          <Route path="/cart" element={staff ? <Navigate to="/" /> : <Cart />} />
          <Route path="/approvals" element={staff ? <StudentApprovals /> : <Navigate to="/" />} />
          <Route path="*" element={<Navigate to="/" />} />
        </Routes>
        <p className="text-center text-xs text-stone-500 pt-8">EquipTrack · College of Technology, CTU Danao</p>
      </main>

      <nav className="fixed bottom-0 inset-x-0 z-20 bg-white/95 backdrop-blur border-t border-stone-200 shadow-2xl pb-[env(safe-area-inset-bottom)]">
        <div className="max-w-5xl mx-auto flex justify-around gap-1 px-2 py-2">
          {bottom.map(b => (
            <NavLink key={b.to} to={b.to} className={tab}>
              <span className="relative text-lg leading-none">{b.icon}<Badge n={b.n} /></span>
              <span className="mt-1">{b.label}</span>
            </NavLink>))}
        </div>
      </nav>
    </div>
  )
}

export default function App() {
  const { profile, loading } = useAuth()
  if (loading) return <p className="p-8">Loading…</p>
  if (!profile) return <Routes><Route path="*" element={<Login />} /></Routes>
  if (profile.role === 'student' && !profile.approved) return (
    <div className="min-h-screen flex items-center justify-center p-6 text-center bg-gradient-to-br from-amber-50 to-cyan-100">
      <div className="bg-white rounded-2xl shadow-xl p-8 max-w-sm space-y-3">
        <h2 className="text-xl font-bold text-teal-900">Waiting for admin approval</h2>
        <p className="text-stone-600 text-sm">Your account was created. The admin must verify you before you can borrow equipment. Please check again later.</p>
        <p className="text-xs text-stone-500">This page updates by itself once the admin approves you. You don't need to log in again.</p>
        <button className="bg-rose-500 hover:bg-rose-600 text-white rounded-full px-4 py-2" onClick={() => supabase.auth.signOut()}>Log out</button>
      </div>
    </div>)
  return <NotifyProvider><CartProvider><Shell /></CartProvider></NotifyProvider>
}