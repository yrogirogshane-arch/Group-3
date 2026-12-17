import { useState } from 'react'
import { Navigate, NavLink, Route, Routes, useLocation, useNavigate } from 'react-router-dom'
import { useAuth } from './auth'
import { supabase } from './lib/supabase'
import { NotifyProvider, useNotify } from './notify'
import { useStaffActionCount } from './monitor'
import { getBig, getTheme, setBig, setTheme, type Theme } from './theme'
import TechBackground from './components/TechBackground'
import StudentNotices from './components/StudentNotices'
import Login from './pages/Login'
import Dashboard from './pages/Dashboard'
import AdminDashboard from './pages/AdminDashboard'
import AdminEquipment from './pages/AdminEquipment'
import AdminList from './pages/AdminList'
import AdminRequests from './pages/AdminRequests'
import EquipmentPage from './pages/Equipment'
import Requests from './pages/Requests'
import ListPage from './pages/ListPage'
import StudentApprovals from './pages/StudentsApprovals'
import { CartProvider, useCart } from './cart'
import Cart from './pages/Cart'

function Badge({ n }: { n: number }) {
  if (n <= 0) return null
  return <span className="absolute -top-1.5 -right-2.5 bg-rose-500 text-white text-[10px] font-bold rounded-full min-w-[18px] h-[18px] flex items-center justify-center px-1 shadow">{n > 99 ? '99+' : n}</span>
}

// goes to the page you were on before, not always Home
function BackArrow() {
  const { pathname } = useLocation()
  const navigate = useNavigate()
  if (pathname === '/') return null
  const back = () => (window.history.state?.idx > 0 ? navigate(-1) : navigate('/'))
  return (
    <button onClick={back} aria-label="Go back" title="Go back"
      className="absolute left-3 top-6 z-10 w-8 h-8 rounded-full bg-white/25 hover:bg-white/40 text-white text-lg font-bold grid place-items-center">←</button>
  )
}

// two header boxes side by side; the original single header is hidden in index.css
function SplitRequests() {
  const box = 'rounded-2xl bg-gradient-to-r from-sky-500 to-indigo-600 text-white shadow'
  return (
    <div className="space-y-4">
      <div className="split-header grid grid-cols-2 gap-3">
        <div className={box}><h1 className="font-extrabold">Requests</h1><p>Approve or reject requests.</p></div>
        <div className={box}><h1 className="font-extrabold">Returns</h1><p>Confirm returned items.</p></div>
      </div>
      <div className="split-body"><AdminRequests /></div>
    </div>)
}

function Shell() {
  const { profile } = useAuth()
  const { unreadFor } = useNotify()
  const { cart } = useCart()
  const actionCount = useStaffActionCount()
  const staff = profile?.role !== 'student'
  const [theme, setT] = useState<Theme>(getTheme)
  const [big, setB] = useState(getBig)

  const toggleTheme = () => { const next: Theme = theme === 'dark' ? 'light' : 'dark'; setTheme(next); setT(next) }
  const toggleBig = () => { setBig(!big); setB(!big) }

  const bottom = staff
    ? [{ to: '/', icon: '🏠', label: 'Home', n: 0 },
       { to: '/requests', icon: '📋', label: 'Requests & returns', n: actionCount },
       { to: '/equipment', icon: '🖥️', label: 'Monitoring', n: 0 }]
    : [{ to: '/', icon: '🏠', label: 'Home', n: 0 },
       { to: '/equipment', icon: '🔍', label: 'Browse equipment', n: 0 },
       { to: '/cart', icon: '🛒', label: 'Cart', n: cart.length },
       { to: '/requests', icon: '📋', label: 'Requests and borrowed items', n: unreadFor('/requests') }]
  const tab = ({ isActive }: { isActive: boolean }) =>
    `flex flex-col items-center flex-1 px-2 py-1.5 rounded-xl text-[11px] sm:text-xs font-semibold text-center leading-tight ${isActive ? 'bg-amber-300 text-teal-900' : 'text-teal-900 hover:bg-teal-50'}`
  const round = 'bg-white/20 hover:bg-white/30 rounded-full w-9 h-9 text-sm font-bold'

  return (
    <div className="relative min-h-screen bg-gradient-to-b from-amber-50 to-cyan-100 text-stone-900">
      <TechBackground />
      <header className="relative z-30 bg-gradient-to-r from-teal-700 via-cyan-700 to-indigo-800 px-3 sm:px-4 py-3 flex items-center gap-2 sm:gap-3 shadow">
        <span className="text-base sm:text-xl font-extrabold text-white">EquipTrack</span>
        <div className="ml-auto text-sm text-white flex items-center gap-2 sm:gap-3">
          <button onClick={toggleTheme} aria-label="Switch between light and dark mode" title="Light / dark mode" className={round}>{theme === 'dark' ? '☀️' : '🌙'}</button>
          <button onClick={toggleBig} aria-label="Bigger text" title="Bigger text" className={`${round} ${big ? 'bg-amber-300 text-teal-900 hover:bg-amber-300' : ''}`}>A+</button>
          <span className="hidden sm:inline">{profile?.full_name} <span className="bg-white/25 rounded-full px-2 py-0.5 text-xs">{profile?.role}</span></span>
          <button className="bg-rose-500 hover:bg-rose-600 rounded-full px-3 py-1.5 text-sm" onClick={() => supabase.auth.signOut()}>Log out</button>
        </div>
      </header>

      <main className="relative z-10 max-w-5xl mx-auto p-3 sm:p-4 pb-32">
        <div className="relative">
          <BackArrow />
          <Routes>
            <Route path="/" element={staff ? <AdminDashboard /> : <div className="space-y-4"><StudentNotices /><Dashboard /></div>} />
            <Route path="/list/:kind" element={staff ? <AdminList /> : <ListPage />} />
            <Route path="/equipment" element={staff ? <AdminEquipment /> : <EquipmentPage />} />
            <Route path="/requests" element={staff ? <SplitRequests /> : <Requests />} />
            <Route path="/cart" element={staff ? <Navigate to="/" /> : <Cart />} />
            <Route path="/approvals" element={staff ? <StudentApprovals /> : <Navigate to="/" />} />
            <Route path="*" element={<Navigate to="/" />} />
          </Routes>
        </div>
        <p className="text-center text-xs text-stone-500 pt-8">EquipTrack · College of Technology, CTU Danao</p>
      </main>

      <nav className="fixed bottom-0 inset-x-0 z-20 bg-white/95 backdrop-blur border-t border-stone-200 shadow-2xl pb-[env(safe-area-inset-bottom)]">
        <div className="max-w-5xl mx-auto flex justify-around gap-1 px-2 py-2">
          {bottom.map(b => (
            <NavLink key={b.to} to={b.to} end={b.to === '/'} className={tab}>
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