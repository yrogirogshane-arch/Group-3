import { useState } from 'react'
import { supabase } from '../lib/supabase'
import { authGate, useAuth } from '../auth'
import TechBackground from '../components/TechBackground'
import PasswordInput from '../components/PasswordInput'

type Role = 'student' | 'admin'

const chips = ['💻 Computers', '🔌 Electronics', '🔬 Lab tools', '📽️ Projectors']
const hello = () => { const h = new Date().getHours(); return h < 12 ? 'Good morning' : h < 18 ? 'Good afternoon' : 'Good evening' }

<<<<<<< HEAD
// Dropdown choices: edit these to match your school
const programs = [
  'BS Information Technology',
  'BS Mechatronics',
  'BS Computer Engineering',
  'BS Electrical Engineering',
  'BIT - Computer Technology',
  'BIT - Drafting Technology',
  'BIT - Electrical Technology',
  'BIT - Electronics Technology',
]
const yearSections = [1, 2, 3, 4].flatMap(y => ['A', 'B', 'C', 'D'].map(s => `${y}-${s}`))
const shifts = ['Day', 'Night']

=======
>>>>>>> d14dc3a1411ecd8e43a0854c9c4ffeeafec701ba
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
  if (t.includes('not confirmed')) return 'Your email is not confirmed yet. Ask your admin to confirm your account.'
  if (t.includes('already registered')) return 'This email is already registered. Please log in instead.'
  if (t.includes('rate limit') || t.includes('too many')) return 'Too many attempts. Please wait a minute and try again.'
  if (t.includes('failed to fetch') || t.includes('network')) return 'Cannot reach the server. Check your internet connection.'
  return m
}

const emptyForm = {
  email: '', password: '', full_name: '', contact: '',
<<<<<<< HEAD
  student_id: '', program: '', year_section: '', shift: '',
  employee_id: '', department: '', access_code: '',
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

=======
  student_id: '', program: '', year_section: '',
  employee_id: '', department: '', access_code: '',
}

>>>>>>> d14dc3a1411ecd8e43a0854c9c4ffeeafec701ba
function AccessCodeInput({ className, value, onChange }: { className: string; value: string; onChange: (e: React.ChangeEvent<HTMLInputElement>) => void }) {
  const [show, setShow] = useState(false)
  return (
    <div className="relative">
      <input className={className + ' pr-11'} type={show ? 'text' : 'password'} placeholder="Admin access code" value={value} onChange={onChange} autoComplete="off" />
      <button type="button" onClick={() => setShow(!show)} aria-label={show ? 'Hide access code' : 'Show access code'} className="absolute inset-y-0 right-3 flex items-center text-stone-500 hover:text-indigo-700">
        {show ? (
          <svg xmlns="http://www.w3.org/2000/svg" width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
            <path d="M17.94 17.94A10.5 10.5 0 0 1 12 19c-6.5 0-10-7-10-7a18.5 18.5 0 0 1 5.06-5.94M9.9 4.24A9.1 9.1 0 0 1 12 5c6.5 0 10 7 10 7a18.5 18.5 0 0 1-2.16 3.19M1 1l22 22" />
            <path d="M14.12 14.12a3 3 0 1 1-4.24-4.24" />
          </svg>
        ) : (
          <svg xmlns="http://www.w3.org/2000/svg" width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
            <path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12z" />
            <circle cx="12" cy="12" r="3" />
          </svg>
        )}
      </button>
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

<<<<<<< HEAD
  const set = (k: string) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) => {
=======
  const set = (k: string) => (e: React.ChangeEvent<HTMLInputElement>) => {
>>>>>>> d14dc3a1411ecd8e43a0854c9c4ffeeafec701ba
    setF({ ...f, [k]: e.target.value })
    if (errors[k]) setErrors({ ...errors, [k]: '' })
  }

  const pickRole = (r: Role) => { setRole(r); setMsg(null); setErrors({}) }
  const toggleRegister = () => { setRegister(!register); setMsg(null); setErrors({}) }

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
      if (role === 'student') {
        if (!f.student_id.trim()) e.student_id = 'Please enter your student ID.'
<<<<<<< HEAD
        if (!f.program) e.program = 'Please select your program.'
        if (!f.year_section) e.year_section = 'Please select your year and section.'
        if (!f.shift) e.shift = 'Please select day or night.'
      } else {
        if (!f.employee_id.trim()) e.employee_id = 'Please enter your employee ID.'
        if (!f.department) e.department = 'Please select your department or office.'
=======
        if (!f.program.trim()) e.program = 'Please enter your program.'
        if (!f.year_section.trim()) e.year_section = 'Please enter your year and section.'
      } else {
        if (!f.employee_id.trim()) e.employee_id = 'Please enter your employee ID.'
        if (!f.department.trim()) e.department = 'Please enter your department or office.'
>>>>>>> d14dc3a1411ecd8e43a0854c9c4ffeeafec701ba
        if (!f.access_code.trim()) e.access_code = 'Please enter the admin access code.'
      }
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
        const code = f.access_code.trim()
        if (role === 'admin') {
          const { data: ok, error: ce } = await supabase.rpc('admin_code_ok', { p_code: code })
          if (ce) { setMsg({ text: friendly(ce.message), ok: false }); return }
          if (!ok) {
            setErrors({ access_code: 'Wrong access code.' })
            setMsg({ text: 'Wrong admin access code. Ask the system owner for the correct code.', ok: false })
            return
          }
        }
        const meta = role === 'student'
<<<<<<< HEAD
          ? { full_name: f.full_name, student_id: f.student_id, program: f.program, year_section: `${f.year_section} (${f.shift})`, contact: f.contact }
=======
          ? { full_name: f.full_name, student_id: f.student_id, program: f.program, year_section: f.year_section, contact: f.contact }
>>>>>>> d14dc3a1411ecd8e43a0854c9c4ffeeafec701ba
          : { full_name: f.full_name, student_id: f.employee_id, program: f.department, year_section: '', contact: f.contact }

        authGate.signingUp = true
        const { data, error } = await supabase.auth.signUp({ email: f.email.trim(), password: f.password, options: { data: meta } })
        if (error) { setMsg({ text: friendly(error.message), ok: false }); return }

        let claimed = true
        if (role === 'admin') {
          claimed = false
          if (data.session) {
            const r = await supabase.rpc('claim_admin', { p_code: code })
            claimed = r.data === true
          }
        }
        await supabase.auth.signOut()

        setF({ ...f, password: '', access_code: '' })
        setRegister(false)
        if (role === 'admin' && !claimed) {
          setMsg({ text: 'Account created, but the admin role could not be set. Please contact the system owner.', ok: false })
        } else if (role === 'admin') {
          setMsg({ text: 'Admin account created! You can now log in as admin.', ok: true })
        } else {
          setMsg({ text: 'Account created! You can log in now, but the admin must approve your account before you can borrow.', ok: true })
        }
      } else {
        const { data, error } = await supabase.auth.signInWithPassword({ email: f.email.trim(), password: f.password })
        if (error) { setMsg({ text: friendly(error.message), ok: false }); return }
        const { data: p } = await supabase.from('profiles').select('role').eq('id', data.user.id).maybeSingle()
        const isAdmin = p?.role === 'admin' || p?.role === 'staff'
        if (role === 'admin' && !isAdmin) {
          await supabase.auth.signOut()
          setMsg({ text: 'This is not an admin account. Please use Log in as student.', ok: false })
        } else if (role === 'student' && isAdmin) {
          await supabase.auth.signOut()
          setMsg({ text: 'This is an admin account. Please use Log in as admin.', ok: false })
        }
      }
    } finally {
      authGate.signingUp = false
      setBusy(false)
    }
  }

  const Err = ({ k }: { k: string }) => errors[k] ? <p className="text-xs text-red-600 -mt-1">{errors[k]}</p> : null

<<<<<<< HEAD
  const dropdown = (k: 'program' | 'year_section' | 'shift' | 'department', label: string, options: string[]) => (
    <>
      <select className={`${inp(errors[k])} bg-white ${f[k] ? '' : 'text-stone-500'}`} aria-label={label} value={f[k]} onChange={set(k)}>
        <option value="" disabled>{label}</option>
        {options.map(o => <option key={o} value={o} className="text-stone-900">{o}</option>)}
      </select>
      <Err k={k} />
    </>
  )

=======
>>>>>>> d14dc3a1411ecd8e43a0854c9c4ffeeafec701ba
  const submitLabel = busy
    ? 'Please wait…'
    : register
      ? (role === 'student' ? 'Create student account' : 'Create admin account')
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
            {register
              ? (role === 'student' ? 'Create student account' : 'Create admin account')
              : (role === 'student' ? 'Welcome back!' : 'Admin / Teacher login')}
          </h2>
          <p className="text-sm text-stone-600">
            {register
              ? (role === 'student' ? 'Fill in your details to start borrowing.' : 'For teachers and staff who manage the equipment.')
              : (role === 'student' ? 'Log in to borrow equipment.' : 'Log in to manage equipment and approve students.')}
          </p>

          {register && (
            <div className="grid grid-cols-2 gap-1 bg-stone-100 rounded-lg p-1">
              {(['student', 'admin'] as Role[]).map(r => (
                <button key={r} type="button" onClick={() => pickRole(r)}
                  className={`rounded-md py-1.5 text-sm font-semibold ${role === r ? `bg-white shadow ${theme[r].title}` : 'text-stone-500'}`}>
                  {r === 'student' ? '🎓 Student' : '🔑 Admin / Teacher'}
                </button>
              ))}
            </div>
          )}

          {register && role === 'student' && <>
            <input className={inp(errors.full_name)} placeholder="Full name" value={f.full_name} onChange={set('full_name')} /><Err k="full_name" />
            <input className={inp(errors.student_id)} placeholder="Student ID" value={f.student_id} onChange={set('student_id')} /><Err k="student_id" />
<<<<<<< HEAD
            {dropdown('program', 'Program', programs)}
            {dropdown('year_section', 'Year and section', yearSections)}
            {dropdown('shift', 'Day or night section', shifts)}
=======
            <input className={inp(errors.program)} placeholder="Program" value={f.program} onChange={set('program')} /><Err k="program" />
            <input className={inp(errors.year_section)} placeholder="Year and section" value={f.year_section} onChange={set('year_section')} /><Err k="year_section" />
>>>>>>> d14dc3a1411ecd8e43a0854c9c4ffeeafec701ba
            <input className={inp(errors.contact)} placeholder="Contact number" value={f.contact} onChange={set('contact')} /><Err k="contact" />
          </>}

          {register && role === 'admin' && <>
            <p className="text-xs rounded-lg px-3 py-2 bg-indigo-50 text-indigo-800">
              Admin accounts need an access code from the system owner.
            </p>
            <input className={inp(errors.full_name)} placeholder="Full name" value={f.full_name} onChange={set('full_name')} /><Err k="full_name" />
            <input className={inp(errors.employee_id)} placeholder="Employee ID" value={f.employee_id} onChange={set('employee_id')} /><Err k="employee_id" />
<<<<<<< HEAD
            {dropdown('department', 'Department / Office', programs)}
=======
            <input className={inp(errors.department)} placeholder="Department / Office" value={f.department} onChange={set('department')} /><Err k="department" />
>>>>>>> d14dc3a1411ecd8e43a0854c9c4ffeeafec701ba
            <input className={inp(errors.contact)} placeholder="Contact number" value={f.contact} onChange={set('contact')} /><Err k="contact" />
          </>}

          <input className={inp(errors.email)} type="email" placeholder="Email" value={f.email} onChange={set('email')} /><Err k="email" />
          <PasswordInput className={inp(errors.password)} value={f.password} onChange={set('password')} /><Err k="password" />
<<<<<<< HEAD
          {register && <PasswordStrength value={f.password} />}
=======
>>>>>>> d14dc3a1411ecd8e43a0854c9c4ffeeafec701ba

          {register && role === 'admin' && <>
            <AccessCodeInput className={inp(errors.access_code)} value={f.access_code} onChange={set('access_code')} /><Err k="access_code" />
          </>}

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

          <div className="border-t border-stone-200 pt-3 text-center text-sm text-stone-600">
            {register ? 'Already have an account? ' : 'No account yet? '}
            <button type="button" className={`font-semibold underline ${t.link}`} onClick={toggleRegister}>
              {register ? 'Log in' : 'Create one'}
            </button>
          </div>
        </form>
      </div>
    </div>
  )
}