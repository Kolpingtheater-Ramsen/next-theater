import { ticketingClosed, ticketingEnabled } from '@/lib/ticketing'
import { NextRequest } from 'next/server'
import { getCloudflareContext } from '@opennextjs/cloudflare'
import { requireAdminAuth } from '@/lib/admin-auth'
import { purgeExpiredBookings } from '@/lib/booking-retention'
import { ticketJson } from '@/lib/ticket-http'

// Manual retry of the same cleanup that runs automatically every five minutes.
export async function DELETE(request: NextRequest) {
  if (!ticketingEnabled()) return ticketingClosed()
  try {
    if (!(await requireAdminAuth(request))) return ticketJson({ success: false, error: 'Bitte melde dich an.' }, 401)
    const result = await purgeExpiredBookings(getCloudflareContext().env.DB)
    return ticketJson({ success: true, ...result,
      message: `${result.deletedBookings} Buchungen und ${result.deletedSeats} Sitzplätze gelöscht.`,
    })
  } catch {
    console.error('Expired ticket cleanup failed')
    return ticketJson({ success: false, error: 'Fehler beim Löschen alter Buchungen' }, 500)
  }
}
