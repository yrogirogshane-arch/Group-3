import { useEffect } from 'react'
import { supabase } from './lib/supabase'

// Runs `load` now, again whenever one of the tables changes, and every few seconds as a backup.
export function useLive(load: () => void, tables: string[], deps: unknown[] = [], everyMs = 8000) {
  useEffect(() => {
    load()
    let channel = supabase.channel('live-' + Math.random().toString(36).slice(2))
    for (const t of tables) channel = channel.on('postgres_changes', { event: '*', schema: 'public', table: t }, () => { load() })
    channel.subscribe()
    const timer = setInterval(load, everyMs)
    return () => { supabase.removeChannel(channel); clearInterval(timer) }
  }, deps)
}