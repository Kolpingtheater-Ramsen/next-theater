import { getRequestContext } from '@cloudflare/next-on-pages'
import { requireAdminAuth } from '@/lib/admin-auth'
import { loadStatsData } from '@/lib/admin-stats'
import { ticketJson } from '@/lib/ticket-http'

export const runtime = 'edge'

export async function GET(request: Request) {
  try {
    if (!(await requireAdminAuth(request))) return ticketJson({ error: 'Bitte melde dich an.' }, 401)
    return ticketJson({ success: true, data: await loadStatsData(getRequestContext().env.DB) })
  } catch {
    console.error('Admin statistics unavailable')
    return ticketJson({ error: 'Die Statistik konnte nicht geladen werden.' }, 503)
  }
}
