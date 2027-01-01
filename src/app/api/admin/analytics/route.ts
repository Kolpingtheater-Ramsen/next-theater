import { ticketingClosed, ticketingEnabled } from '@/lib/ticketing'
import { getCloudflareContext } from '@opennextjs/cloudflare'
import { requireAdminAuth } from '@/lib/admin-auth'
import { loadStatsData } from '@/lib/admin-stats'
import { ticketJson } from '@/lib/ticket-http'

export async function GET(request: Request) {
  if (!ticketingEnabled()) return ticketingClosed()
  try {
    if (!(await requireAdminAuth(request))) return ticketJson({ error: 'Bitte melde dich an.' }, 401)
    return ticketJson({ success: true, data: await loadStatsData(getCloudflareContext().env.DB) })
  } catch {
    console.error('Admin statistics unavailable')
    return ticketJson({ error: 'Die Statistik konnte nicht geladen werden.' }, 503)
  }
}
