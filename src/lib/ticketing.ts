import { getCloudflareContext } from '@opennextjs/cloudflare'
import { ticketJson } from './ticket-http'

// Off unless the server explicitly opens ticketing. A preview or session
// can never override the switch, including for previously issued ticket URLs.
export function ticketingEnabled() {
  return getCloudflareContext().env.TICKETING_ENABLED === 'true'
}

export function ticketingClosed() {
  return ticketJson({
    success: false,
    code: 'ticketing_closed',
    error: 'Die Vorstellungen sind vorbei. Das Ticketsystem ist geschlossen.',
  }, 410)
}
