'use client'

import { useSyncExternalStore } from 'react'

type Theme = 'dark' | 'light'
const themeChanged = 'theater-theme-change'

function defaultTheme(): Theme {
  const query = new URLSearchParams(location.search).get('theme')
  if (query === 'light' || query === 'dark') return query
  try {
    const saved = localStorage.getItem('theme')
    if (saved === 'light' || saved === 'dark') return saved
  } catch { /* Storage is optional. */ }
  return window.matchMedia('(prefers-color-scheme: light)').matches ? 'light' : 'dark'
}

function currentTheme(): Theme {
  return document.documentElement.dataset.theme === 'light' ? 'light' : 'dark'
}

function applyTheme(theme: Theme) {
  document.documentElement.setAttribute('data-theme', theme)
  window.dispatchEvent(new Event(themeChanged))
}

// The desktop and mobile buttons reflect the same document, including tab changes.
function subscribe(notify: () => void) {
  applyTheme(defaultTheme())
  const sync = (event: StorageEvent) => {
    if (event.key === 'theme') applyTheme(defaultTheme())
  }
  window.addEventListener(themeChanged, notify)
  window.addEventListener('storage', sync)
  return () => {
    window.removeEventListener(themeChanged, notify)
    window.removeEventListener('storage', sync)
  }
}

export default function ThemeToggle() {
  const theme = useSyncExternalStore(subscribe, currentTheme, () => null)
  function toggle() {
    const next = currentTheme() === 'dark' ? 'light' : 'dark'
    applyTheme(next)
    try { localStorage.setItem('theme', next) } catch { /* Private mode. */ }
  }
  return (
    <button
      type='button'
      aria-label='Theme umschalten'
      className='px-3 py-1 rounded border border-site-700 hover:border-kolping-500 text-sm'
      onClick={toggle}
    >
      {theme ? (theme === 'dark' ? '☀️' : '🌙') : '🌓'}
    </button>
  )
}
