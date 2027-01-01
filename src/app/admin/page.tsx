import { ticketingEnabled } from '@/lib/ticketing'
import { cookies } from 'next/headers'
import { redirect } from 'next/navigation'
import { hasAdminSession } from '@/lib/admin-auth'
import AdminLoginForm from './AdminLoginForm'

export const dynamic = 'force-dynamic'

type Props = { searchParams: Promise<{ weiter?: string | string[] }> }

export default async function AdminPage({ searchParams }: Props) {
  if (!ticketingEnabled()) redirect('/')
  const destination = (await searchParams).weiter === 'vorab' ? '/booking/vorab' : '/admin/dashboard'
  const token = (await cookies()).get('admin-token')?.value
  if (await hasAdminSession(token)) redirect(destination)

  return <AdminLoginForm destination={destination} />
}
