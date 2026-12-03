'use client'

import Link from 'next/link'
import { usePathname, useRouter } from 'next/navigation'
import { useState } from 'react'

// Each area has its own colour, so you see at a glance where you are.
const pages = [
  { href: '/admin/scan', label: 'Einlass', color: 'var(--perf-3)', icon: 'M4 8a2 2 0 0 1 2-2h12a2 2 0 0 1 2 2v2a2 2 0 0 0 0 4v2a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2v-2a2 2 0 0 0 0-4Zm5 4 2 2 4-4' },
  { href: '/admin/dashboard', label: 'Buchungen', color: 'var(--perf-1)', icon: 'M9 6h11M9 12h11M9 18h11M4 6h.01M4 12h.01M4 18h.01' },
  { href: '/admin/analytics', label: 'Statistik', color: 'var(--perf-5)', icon: 'M4 20V10m6 10V4m6 16v-7m4 7H2' },
  { href: '/admin/plays', label: 'Termine', color: 'var(--perf-2)', icon: 'M5 5h14a1 1 0 0 1 1 1v13a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V6a1 1 0 0 1 1-1Zm-1 5h16M8 3v4m8-4v4' },
]

export default function AdminNavigation() {
  const pathname = usePathname()
  const router = useRouter()
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  if (pathname === '/admin') return null

  async function logout() {
    setBusy(true)
    setError('')
    try {
      const response = await fetch('/api/admin/logout', { method: 'POST', credentials: 'include' })
      if (!response.ok) throw new Error('logout')
      router.replace('/admin')
      router.refresh()
    } catch {
      setError('Abmelden fehlgeschlagen. Bitte erneut versuchen.')
    } finally { setBusy(false) }
  }

  return (
    <div className='admin-navigation'>
      <div className='admin-hero'>
        <Link href='/admin/dashboard' className='admin-brand'><small>Hinter den Kulissen</small>Theaterverwaltung</Link>
        <button type='button' onClick={logout} disabled={busy} className='admin-button admin-hero-button'>
          {busy ? 'Abmelden …' : 'Abmelden'}
        </button>
      </div>
      <nav aria-label='Theaterverwaltung' className='admin-tabs'>
        {pages.map(page => (
          <Link key={page.href} href={page.href} aria-current={pathname === page.href ? 'page' : undefined}
            style={{ '--c': page.color } as React.CSSProperties}>
            <svg viewBox='0 0 24 24' fill='none' stroke='currentColor' strokeWidth={2} strokeLinecap='round' strokeLinejoin='round' aria-hidden='true'><path d={page.icon} /></svg>
            {page.label}
          </Link>
        ))}
      </nav>
      {error && <p role='alert' className='admin-error'>{error}</p>}
    </div>
  )
}
