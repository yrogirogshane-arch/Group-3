import { useState } from 'react'
import { supabase } from '../lib/supabase'
import { authGate, useAuth } from '../auth'
import TechBackground from '../components/TechBackground'
import PasswordInput from '../components/PasswordInput'

type Role = 'student' | 'admin'

const chips = ['💻 Computers', '🔌 Electronics', '🔬 Lab tools', '📽️ Projectors']
const hello = () => { const h = new Date().getHours(); return h < 12 ? 'Good morning' : h < 18 ? 'Good afternoon' : 'Good evening' }

const programs = [
  'BS Information Technology',
  'BS Mechatronics',
  'BIT - Computer Technology',
  'BIT - Drafting Technology',
  'BIT - Electrical Technology',
  'BIT - Electronics Technology',
]
const yearSections = [1, 2, 3, 4].flatMap(y => ['A', 'B', 'C', 'D'].map(s => `${y}-${s}`))
const shifts = ['Day', 'Night']

const theme = {
  student: {
    title: 'text-teal-900',
    btn: 'bg-teal-700 hover:bg-teal-800',
    link: 'text-teal-800',
    outline: 'border-teal-700 text-teal-800 hover:bg-teal-50',
    card: 'border-amber-100',
    ring: 'focus:ring-amber-400 focus:border-amber-400',
    side: 'from-teal-700 via-cyan-700 to-indigo-800',
    bg: 'from-amber-50 to-cyan-100',
  },
  admin: {
    title: 'text-indigo-900',
    btn: 'bg-indigo-700 hover:bg-indigo-800',
    link: 'text-indigo-800',
    outline: 'border-indigo-700 text-indigo-800 hover:bg-indigo-50',
    card: 'border-indigo-200',
    ring: 'focus:ring-indigo-400 focus:border-indigo-400',
    side: 'from-indigo-800 via-indigo-700 to-slate-800',
    bg: 'from-indigo-50 to-slate-200',
  },
}

const friendly = (m: string) => {
  const t = m.toLowerCase()
  if (t.includes('invalid login')) return 'Wrong email or password. Please check and try again.'
  if (t.includes('not confirmed')) return 'Your email is not confirmed yet. Please contact your instructor.'
  if (t.includes('already registered')) return 'This email is already registered. Please log in instead.'
  if (t.includes('rate limit') || t.includes('too many')) return 'Too many attempts. Please wait a minute and try again.'
  if (t.includes('failed to fetch') || t.includes('network')) return 'Cannot reach the server. Check your internet connection.'
  return m
}

const emptyForm = {
  email: '', password: '', full_name: '', contact: '',
  student_id: '', program: '', year_section: '', shift: '',
}

function PasswordStrength({ value }: { value: string }) {
  if (!value) return <p className="text-xs text-stone-500">Use 8 or more characters with uppercase, lowercase, numbers and symbols.</p>
  const points = [value.length >= 8, /[a-z]/.test(value) && /[A-Z]/.test(value), /\d/.test(value), /[^A-Za-z0-9]/.test(value)].filter(Boolean).length
  const level = value.length < 8 || points <= 2 ? 1 : points === 3 ? 2 : 3
  const { label, bar, text } = [
    { label: 'Weak', bar: 'bg-red-500', text: 'text-red-600' },
    { label: 'Medium', bar: 'bg-amber-500', text: 'text-amber-700' },
    { label: 'Strong', bar: 'bg-emerald-600', text: 'text-emerald-700' },
  ][level - 1]
  return (
    <div aria-live="polite">
      <div className="grid grid-cols-3 gap-1">
        {[1, 2, 3].map(n => <span key={n} className={`h-1.5 rounded-full ${n <= level ? bar : 'bg-stone-200'}`} />)}
      </div>
      <p className={`text-xs mt-1 ${text}`}>Password strength: <b>{label}</b></p>
      {level < 3 && <p className="text-xs text-stone-500">Use 8 or more characters with uppercase, lowercase, numbers and symbols.</p>}
    </div>
  )
}

export default function Login() {
  const { loadError } = useAuth()
  const [role, setRole] = useState<Role>('student')
  const [register, setRegister] = useState(false)
  const [f, setF] = useState(emptyForm)
  const [msg, setMsg] = useState<{ text: string; ok: boolean } | null>(null)
  const [errors, setErrors] = useState<Record<string, string>>({})
  const [busy, setBusy] = useState(false)
  const t = theme[role]

  const inp = (bad?: string) =>
    `w-full border rounded-lg px-3 py-2.5 focus:outline-none focus:ring-2 ${bad ? 'border-red-500' : 'border-stone-300'} ${t.ring}`

  const set = (k: string) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) => {
    setF({ ...f, [k]: e.target.value })
    if (errors[k]) setErrors({ ...errors, [k]: '' })
  }

  const pickRole = (r: Role) => { setRole(r); setMsg(null); setErrors({}) }
  // Sign-up is for students only. The admin account is created by the system owner.
  const toggleRegister = () => { setRole('student'); setRegister(!register); setMsg(null); setErrors({}) }

  const validate = () => {
    const e: Record<string, string> = {}
    const email = f.email.trim()
    if (!email) e.email = 'Please enter your email.'
    else if (!/^\S+@\S+\.\S+$/.test(email)) e.email = 'Enter a valid email address (example: name@gmail.com).'
    if (!f.password) e.password = 'Please enter your password.'
    else if (register && f.password.length < 6) e.password = 'Password must be at least 6 characters.'
    if (register) {
      if (!f.full_name.trim()) e.full_name = 'Please enter your full name.'
      if (!f.contact.trim()) e.contact = 'Please enter your contact number.'
      if (!f.student_id.trim()) e.student_id = 'Please enter your student ID.'
      if (!f.program) e.program = 'Please select your program.'
      if (!f.year_section) e.year_section = 'Please select your year and section.'
      if (!f.shift) e.shift = 'Please select day or night.'
    }
    return e
  }

  const submit = async (e: React.FormEvent) => {
    e.preventDefault(); setMsg(null)
    const errs = validate(); setErrors(errs)
    if (Object.keys(errs).length) { setMsg({ text: 'Please fix the highlighted fields.', ok: false }); return }
    setBusy(true)
    try {
      if (register) {
        const meta = {
          full_name: f.full_name.trim(),
          student_id: f.student_id.trim(),
          program: f.program,
          year_section: `${f.year_section} (${f.shift})`,
          contact: f.contact.trim(),
        }
        authGate.signingUp = true
        const { error } = await supabase.auth.signUp({ email: f.email.trim(), password: f.password, options: { data: meta } })
        if (error) { setMsg({ text: friendly(error.message), ok: false }); return }
        await supabase.auth.signOut()
        setF({ ...f, password: '' })
        setRegister(false)
        setMsg({ text: 'Account created! You can log in now.', ok: true })
      } else {
        const { data, error } = await supabase.auth.signInWithPassword({ email: f.email.trim(), password: f.password })
        if (error) { setMsg({ text: friendly(error.message), ok: false }); return }
        const { data: p } = await supabase.from('profiles').select('role').eq('id', data.user.id).maybeSingle()
        const isAdmin = p?.role === 'admin' || p?.role === 'staff'
        if (role === 'admin' && !isAdmin) {
          await supabase.auth.signOut()
          setMsg({ text: 'This is not the admin account. Please use Log in as student.', ok: false })
        } else if (role === 'student' && isAdmin) {
          await supabase.auth.signOut()
          setMsg({ text: 'This is the admin account. Please use Log in as admin.', ok: false })
        }
      }
    } finally {
      authGate.signingUp = false
      setBusy(false)
    }
  }

  const Err = ({ k }: { k: string }) => errors[k] ? <p className="text-xs text-red-600 -mt-1">{errors[k]}</p> : null

  const dropdown = (k: 'program' | 'year_section' | 'shift', label: string, options: string[]) => (
    <>
      <select className={`${inp(errors[k])} bg-white ${f[k] ? '' : 'text-stone-500'}`} aria-label={label} value={f[k]} onChange={set(k)}>
        <option value="" disabled>{label}</option>
        {options.map(o => <option key={o} value={o} className="text-stone-900">{o}</option>)}
      </select>
      <Err k={k} />
    </>
  )

  const submitLabel = busy
    ? 'Please wait…'
    : register
      ? 'Create student account'
      : (role === 'student' ? 'Log in as student' : 'Log in as admin')

  return (
    <div className="min-h-screen grid md:grid-cols-2">
      <div className={`relative bg-gradient-to-br ${t.side} text-white px-5 py-6 md:p-14 flex flex-col justify-center`}>
        <TechBackground dark />
        <div className="relative z-10">
          <p className="text-amber-300 font-semibold md:text-lg mb-1">{hello()}, technologist! 👋</p>
          <h1 className="text-3xl md:text-5xl font-extrabold mb-1 md:mb-2">EquipTrack</h1>
          <p className="text-cyan-100 font-medium text-sm md:text-base md:mb-4">College of Technology · CTU Danao</p>
          <p className="hidden md:block text-lg text-cyan-50 mb-6 max-w-md">Borrow school equipment, track every return, and never lose an item again.</p>
          <div className="hidden md:flex flex-wrap gap-2">{chips.map(c => <span key={c} className="bg-white/20 backdrop-blur rounded-full px-3 py-1 text-sm">{c}</span>)}</div>
        </div>
      </div>

      <div className={`relative flex items-center justify-center p-4 sm:p-6 bg-gradient-to-br ${t.bg}`}>
        <TechBackground />
        <form noValidate onSubmit={submit} className={`relative z-10 bg-white rounded-2xl shadow-xl border ${t.card} p-6 sm:p-7 w-full max-w-sm space-y-3`}>
          <h2 className={`text-2xl font-bold ${t.title}`}>
            {register ? 'Create student account' : (role === 'student' ? 'Welcome back!' : 'Admin login')}
          </h2>
          <p className="text-sm text-stone-600">
            {register
              ? 'Fill in your details to start borrowing.'
              : (role === 'student' ? 'Log in to borrow equipment.' : 'Log in to monitor equipment and requests.')}
          </p>

          {register && <>
            <input className={inp(errors.full_name)} placeholder="Full name" value={f.full_name} onChange={set('full_name')} /><Err k="full_name" />
            <input className={inp(errors.student_id)} placeholder="Student ID" value={f.student_id} onChange={set('student_id')} /><Err k="student_id" />
            {dropdown('program', 'Program', programs)}
            {dropdown('year_section', 'Year and section', yearSections)}
            {dropdown('shift', 'Day or night section', shifts)}
            <input className={inp(errors.contact)} placeholder="Contact number" value={f.contact} onChange={set('contact')} /><Err k="contact" />
          </>}

          <input className={inp(errors.email)} type="email" placeholder="Email" value={f.email} onChange={set('email')} /><Err k="email" />
          <PasswordInput className={inp(errors.password)} value={f.password} onChange={set('password')} /><Err k="password" />
          {register && <PasswordStrength value={f.password} />}

          <button disabled={busy} className={`w-full ${t.btn} disabled:opacity-60 text-white font-semibold rounded-lg py-2.5`}>
            {submitLabel}
          </button>

          {!register && (
            <button type="button" onClick={() => pickRole(role === 'student' ? 'admin' : 'student')}
              className={`w-full border-2 ${theme[role === 'student' ? 'admin' : 'student'].outline} font-semibold rounded-lg py-2`}>
              {role === 'student' ? '🔑 Log in as admin' : '🎓 Log in as student'}
            </button>
          )}

          {msg && <p className={`text-sm rounded-lg px-3 py-2 ${msg.ok ? 'bg-emerald-50 text-emerald-800' : 'bg-red-50 text-red-700'}`}>{msg.text}</p>}
          {!msg && loadError && <p className="text-sm rounded-lg px-3 py-2 bg-red-50 text-red-700">You are signed in, but your profile could not be loaded: {loadError}</p>}

          {(register || role === 'student') && (
            <div className="border-t border-stone-200 pt-3 text-center text-sm text-stone-600">
              {register ? 'Already have an account? ' : 'No account yet? '}
              <button type="button" className={`font-semibold underline ${t.link}`} onClick={toggleRegister}>
                {register ? 'Log in' : 'Create one'}
              </button>
            </div>
          )}
        </form>
      </div>
    </div>
  )
}