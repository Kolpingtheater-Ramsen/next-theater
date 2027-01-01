import type { Metadata } from 'next'
import { redirect } from 'next/navigation'
import { ticketingEnabled } from '@/lib/ticketing'
import './tickets.css'

export const dynamic = 'force-dynamic'

export const metadata: Metadata = {
  title: 'Tickets | Kolpingtheater Ramsen',
  robots: { index: false, follow: false },
  referrer: 'no-referrer',
}

export default function BookingLayout({ children }: { children: React.ReactNode }) {
  if (!ticketingEnabled()) redirect('/')
  return <div className='ticket-flow'>{children}</div>
}
