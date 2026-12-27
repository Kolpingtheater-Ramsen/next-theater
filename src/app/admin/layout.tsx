import type { Metadata } from 'next'
import AdminNavigation from '@/components/admin/AdminNavigation'
import './admin.css'

// Static Pages HTML receives an additional analytics script at the CDN.
// Deliver the administration through the same private edge route as login.
export const runtime = 'edge'
export const dynamic = 'force-dynamic'

export const metadata: Metadata = {
  title: 'Theaterverwaltung | Kolpingtheater Ramsen',
  robots: { index: false, follow: false },
  referrer: 'no-referrer',
}

export default function AdminLayout({ children }: { children: React.ReactNode }) {
  return <div className='admin-area'><AdminNavigation />{children}</div>
}
