import { ticketingClosed, ticketingEnabled } from '@/lib/ticketing'
import { getCloudflareContext } from '@opennextjs/cloudflare'
import { requireAdminAuth } from '@/lib/admin-auth'
import { getBookingById } from '@/lib/db'
import { admissionTicket, ticketJson } from '@/lib/ticket-http'

export async function GET(request: Request) {
  if (!ticketingEnabled()) return ticketingClosed()
  try {
    if (!(await requireAdminAuth(request))) return ticketJson({ error: 'Bitte melde dich an.' }, 401)
    const code = new URL(request.url).searchParams.get('code') || ''
    const { env } = getCloudflareContext()
    let id = code
    if (code.startsWith('KTR1:')) {
      const row = await env.DB.prepare('SELECT id FROM bookings WHERE admission_token = ?')
        .bind(code.slice(5)).first<{ id: string }>()
      id = row?.id || ''
    }
    const booking = id && await getBookingById(env.DB, id)
    return booking
      ? ticketJson({ success: true, booking: admissionTicket(booking) })
      : ticketJson({ error: 'Ticket nicht gefunden.' }, 404)
  } catch {
    return ticketJson({ error: 'Ticket konnte nicht geladen werden.' }, 503)
  }
}
