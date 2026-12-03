import { getRequestContext } from '@cloudflare/next-on-pages'
import { requireAdminAuth } from '@/lib/admin-auth'
import { loadAdminStats } from '@/lib/admin-stats'
import { ticketJson } from '@/lib/ticket-http'

export const runtime = 'edge'

export async function GET(request: Request) {
  if (!(await requireAdminAuth(request))) return ticketJson({ error: 'Bitte melde dich an.' }, 401)
  try {
    return ticketJson({ success: true, data: await loadAdminStats(getRequestContext().env.DB) })
  } catch (error) {
    console.error('Error fetching analytics:', error)
    return ticketJson({ error: 'Die Statistik konnte nicht geladen werden.' }, 503)
  }
}
