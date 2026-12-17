const THEME = 'equiptrack-theme'
const BIG = 'equiptrack-bigtext'
export type Theme = 'light' | 'dark'

export const getTheme = (): Theme => {
  try { const s = localStorage.getItem(THEME); if (s === 'dark' || s === 'light') return s } catch { /* ignore */ }
  return window.matchMedia?.('(prefers-color-scheme: dark)').matches ? 'dark' : 'light'
}
export const setTheme = (t: Theme) => {
  try { localStorage.setItem(THEME, t) } catch { /* ignore */ }
  document.documentElement.classList.toggle('dark', t === 'dark')
}
export const getBig = () => { try { return localStorage.getItem(BIG) === '1' } catch { return false } }
export const setBig = (b: boolean) => {
  try { localStorage.setItem(BIG, b ? '1' : '0') } catch { /* ignore */ }
  document.documentElement.classList.toggle('big', b)
}

// Runs once when the app loads, so there is no flash of the wrong theme
setTheme(getTheme())
setBig(getBig())