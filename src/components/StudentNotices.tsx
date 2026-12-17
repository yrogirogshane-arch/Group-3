import { useNavigate } from 'react-router-dom'
import { useNotify } from '../notify'

const when = (iso: string) => new Date(iso).toLocaleString([], { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' })

export default function StudentNotices() {
  const { notes, unread, markRead } = useNotify()
  const go = useNavigate()
  return (
    <section className="w-full max-w-md bg-white/90 rounded-2xl shadow p-3">
      <div className="flex items-center gap-2 mb-2">
        <h2 className="font-bold text-sm text-teal-900 mr-auto">
          🔔 Notices from admin
          {unread > 0 && <span className="ml-2 bg-rose-500 text-white text-xs font-bold rounded-full px-2 py-0.5">{unread} new</span>}
        </h2>
        {unread > 0 && <button className="text-xs underline text-teal-800" onClick={() => markRead()}>Mark all read</button>}
      </div>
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
      </ul>
    </section>
  )
}