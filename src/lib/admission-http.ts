import { ticketingClosed, ticketingEnabled } from './ticketing'
import { getCloudflareContext } from '@opennextjs/cloudflare'
import { requireAdminAuth } from './admin-auth'
import { changeAdmission, getBookingById } from './db'
import { syncWalletPass } from './google-wallet'
import { admissionTicket, readBody, ticketJson } from './ticket-http'
import { admittedSeats } from './tickets'

export async function handleAdmission(request: Request, entering: boolean) {
  if (!ticketingEnabled()) return ticketingClosed()
  try {
    if (!(await requireAdminAuth(request))) return ticketJson({ error: 'Bitte melde dich an.' }, 401)
    const { env, ctx } = getCloudflareContext()
    const { bookingId, seats, version } = await readBody(request)
    if (typeof bookingId !== 'string') return ticketJson({ error: 'Ticket fehlt.' }, 400)
    const booking = await getBookingById(env.DB, bookingId)
    if (!booking || booking.status === 'cancelled') return ticketJson({ error: 'Ticket nicht gültig.' }, 409)
    // Older clients can still handle an untouched group as a whole, never a partial one.
    const legacy = seats === undefined && version === undefined
    const inside = admittedSeats(booking)
    if (legacy ? inside.length > 0 && inside.length < booking.seats.length : version !== booking.version) {
      return ticketJson({ error: 'Einlass inzwischen geändert. Bitte prüfe die Plätze erneut.' }, 409)
    }
    const selection = legacy ? booking.seats : seats
    if (!Array.isArray(selection) || !selection.length || selection.length > booking.seats.length ||
      new Set(selection).size !== selection.length || selection.some(seat => !booking.seats.includes(seat))) {
      return ticketJson({ error: 'Bitte wähle gültige Plätze dieses Tickets.' }, 400)
    }
    if (!(await changeAdmission(env.DB, booking, entering, selection))) {
      return ticketJson({ error: 'Einlass inzwischen geändert. Bitte prüfe die Plätze erneut.' }, 409)
    }
    ctx.waitUntil(syncWalletPass(env, bookingId))
    const saved = await getBookingById(env.DB, bookingId)
    if (!saved) return ticketJson({ error: 'Ticket nicht mehr verfügbar.' }, 409)
    return ticketJson({ success: true, booking: admissionTicket(saved) })
  } catch (error) {
    return ticketJson({ error: 'Einlass konnte nicht gespeichert werden.' }, error instanceof SyntaxError ? 400 : 503)
  }
}
