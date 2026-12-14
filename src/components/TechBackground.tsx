const icons: [string, string, string][] = [
  ['⚙️', 'left-[6%] top-[10%]', '0s'], ['💻', 'right-[8%] top-[14%]', '1.5s'], ['🔌', 'left-[14%] bottom-[14%]', '3s'],
  ['📡', 'right-[12%] bottom-[18%]', '2s'], ['🔧', 'left-[48%] top-[6%]', '4s'], ['🖥️', 'right-[40%] bottom-[8%]', '1s'],
]
// Circuit-board pattern plus floating tech icons, themed for the College of Technology
export default function TechBackground({ dark = false }: { dark?: boolean }) {
  const c = dark ? '#ffffff' : '#0f766e'
  const id = dark ? 'circuit-d' : 'circuit-l'
  return (
    <div className="absolute inset-0 overflow-hidden pointer-events-none" aria-hidden="true">
      <svg className="absolute inset-0 w-full h-full" style={{ opacity: dark ? 0.2 : 0.12 }}>
        <defs>
          <pattern id={id} width="120" height="120" patternUnits="userSpaceOnUse">
            <path d="M0 30h40l15 15h35M60 120V90l15-15h45M0 90h25l10-10M95 0v25l-15 15" fill="none" stroke={c} strokeWidth="2" />
            <circle cx="40" cy="30" r="4" fill={c} /><circle cx="90" cy="45" r="4" fill={c} /><circle cx="120" cy="75" r="4" fill={c} /><circle cx="35" cy="80" r="4" fill={c} />
          </pattern>
        </defs>
        <rect width="100%" height="100%" fill={`url(#${id})`} />
      </svg>
      {icons.map(([e, pos, delay]) => (
        <span key={e} className={`floaty absolute text-5xl ${pos}`} style={{ animationDelay: delay, opacity: dark ? 0.35 : 0.22 }}>{e}</span>
      ))}
    </div>
  )
}
