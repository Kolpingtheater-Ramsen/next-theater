import { getRequestContext } from '@cloudflare/next-on-pages'
import { requireAdminAuth } from '@/lib/admin-auth'
import { deleteCancelledBooking } from '@/lib/db'
import { ticketJson } from '@/lib/ticket-http'

export const runtime = 'edge'

export async function DELETE(request: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    if (!(await requireAdminAuth(request))) return ticketJson({ error: 'Bitte melde dich an.' }, 401)
    if (await deleteCancelledBooking(getRequestContext().env.DB, (await params).id)) return ticketJson({ success: true })
    return ticketJson({ error: 'Nur stornierte Buchungen lassen sich löschen. Mit Wallet-Karte erst, wenn die Stornierung dort angekommen ist.' }, 409)
  } catch { return ticketJson({ error: 'Die Buchung konnte nicht gelöscht werden.' }, 503) }
}
