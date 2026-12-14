import { useState } from 'react'
interface Props { value: string; onChange: (e: React.ChangeEvent<HTMLInputElement>) => void; className: string; placeholder?: string }
export default function PasswordInput({ value, onChange, className, placeholder = 'Password (6+ characters)' }: Props) {
  const [show, setShow] = useState(false)
  const p = { fill: 'none', stroke: 'currentColor', strokeWidth: 2, strokeLinecap: 'round' as const, strokeLinejoin: 'round' as const }
  return (
    <div className="relative">
      <input className={className + ' pr-11'} type={show ? 'text' : 'password'} placeholder={placeholder} required minLength={6} value={value} onChange={onChange} />
      <button type="button" aria-label={show ? 'Hide password' : 'Show password'} onClick={() => setShow(!show)}
        className="absolute right-3 top-1/2 -translate-y-1/2 text-stone-500 hover:text-teal-700">
        <svg width="22" height="22" viewBox="0 0 24 24" {...p}>
          {show
            ? <><path d="M17.94 17.94A10.07 10.07 0 0 1 12 20c-7 0-11-8-11-8a18.45 18.45 0 0 1 5.06-5.94M9.9 4.24A9.12 9.12 0 0 1 12 4c7 0 11 8 11 8a18.5 18.5 0 0 1-2.16 3.19m-6.72-1.07a3 3 0 1 1-4.24-4.24" /><line x1="1" y1="1" x2="23" y2="23" /></>
            : <><path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z" /><circle cx="12" cy="12" r="3" /></>}
        </svg>
      </button>
    </div>
  )
}
