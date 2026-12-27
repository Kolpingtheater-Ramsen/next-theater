import { getRequestContext } from '@cloudflare/next-on-pages'
import { requireAdminAuth } from '@/lib/admin-auth'
import { syncPendingWalletPasses } from '@/lib/google-wallet'
import { ticketJson } from '@/lib/ticket-http'

export const runtime = 'edge'

export async function POST(request: Request) {
  try {
    if (!(await requireAdminAuth(request))) return ticketJson({ error: 'Bitte melde dich an.' }, 401)
    const result = await syncPendingWalletPasses(getRequestContext().env)
    return ticketJson({ success: true, ...result })
  } catch {
    return ticketJson({ error: 'Wallet-Aktualisierung konnte nicht gestartet werden.' }, 503)
  }
}
