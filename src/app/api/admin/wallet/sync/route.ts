import { ticketingClosed, ticketingEnabled } from '@/lib/ticketing'
import { getCloudflareContext } from '@opennextjs/cloudflare'
import { requireAdminAuth } from '@/lib/admin-auth'
import { syncPendingWalletPasses } from '@/lib/google-wallet'
import { ticketJson } from '@/lib/ticket-http'

export async function POST(request: Request) {
  if (!ticketingEnabled()) return ticketingClosed()
  try {
    if (!(await requireAdminAuth(request))) return ticketJson({ error: 'Bitte melde dich an.' }, 401)
    const result = await syncPendingWalletPasses(getCloudflareContext().env)
    return ticketJson({ success: true, ...result })
  } catch {
    return ticketJson({ error: 'Wallet-Aktualisierung konnte nicht gestartet werden.' }, 503)
  }
}
