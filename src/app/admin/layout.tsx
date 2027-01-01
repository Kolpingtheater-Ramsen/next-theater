import { ticketingEnabled } from '@/lib/ticketing'
import { redirect } from 'next/navigation'
import type { Metadata } from 'next'
import AdminNavigation from '@/components/admin/AdminNavigation'
import './admin.css'

// Keep the entire administration dynamic, with the same private headers as login.
export const dynamic = 'force-dynamic'

export const metadata: Metadata = {
  title: 'Theaterverwaltung | Kolpingtheater Ramsen',
  robots: { index: false, follow: false },
  referrer: 'no-referrer',
}

export default function AdminLayout({ children }: { children: React.ReactNode }) {
  if (!ticketingEnabled()) redirect('/')
  return <div className='admin-area'><AdminNavigation />{children}</div>
}
