import { useEffect, useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { useNotify } from '../notify'

const when = (iso: string) => new Date(iso).toLocaleString([], { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' })

const KEY = 'equiptrack-notices-min'
const readMin = () => { try { return localStorage.getItem(KEY) === '1' } catch { return false } }
const saveMin = (v: boolean) => { try { localStorage.setItem(KEY, v ? '1' : '0') } catch { /* ignore */ } }

export default function StudentNotices() {
  const { notes, unread, markRead } = useNotify()
  const go = useNavigate()
  const [min, setMin] = useState(readMin)
  const prevUnread = useRef(unread)

  const toggle = () => setMin(m => { saveMin(!m); return !m })

  // a brand new notice opens the box again so it is not missed
  useEffect(() => {
    if (unread > prevUnread.current && min) { setMin(false); saveMin(false) }
    prevUnread.current = unread
  }, [unread])

  return (
    <section className="w-full max-w-md bg-white/90 rounded-2xl shadow p-3">
      <div className={`flex items-center gap-2 ${min ? '' : 'mb-2'}`}>
        {/* tap the title to open or close, like "Borrow time per category" */}
        <button
          onClick={toggle}
          aria-expanded={!min}
          title={min ? 'Show notices' : 'Hide notices'}
          className="mr-auto flex items-center gap-2 text-left font-bold text-teal-900 cursor-pointer">
          <span className="text-[0.65em] leading-none">{min ? '▶' : '▼'}</span>
          <span>🔔 Notices from admin</span>
          {unread > 0 && <span className="bg-rose-500 text-white text-xs font-bold rounded-full px-2 py-0.5">{unread} new</span>}
        </button>
        {!min && unread > 0 && <button className="text-xs underline text-teal-800" onClick={() => markRead()}>Mark all read</button>}
      </div>

      {!min && (
        <ul className="divide-y text-sm">
          {notes.slice(0, 5).map(n => (
            <li key={n.id}>
              <button className={`w-full text-left py-2 px-1 rounded ${n.read ? '' : 'bg-amber-50'}`}
                onClick={() => { markRead(n.link ?? undefined); if (n.link) go(n.link) }}>
                <p className="font-semibold">{n.read ? '' : '● '}{n.title}</p>
                {n.body && <p className="text-xs text-stone-600">{n.body}</p>}
                <p className="text-[11px] text-stone-400">{when(n.created_at)}</p>
              </button>
            </li>))}
          {notes.length === 0 && <li className="py-2 text-stone-500">No notices yet.</li>}
        </ul>)}
    </section>
  )
}