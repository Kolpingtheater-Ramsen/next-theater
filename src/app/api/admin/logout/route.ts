import { ticketingClosed, ticketingEnabled } from '@/lib/ticketing'
import { revokeAdminToken } from '@/lib/admin-auth'
import { sameOrigin, ticketJson } from '@/lib/ticket-http'

export async function POST(request: Request) {
  if (!ticketingEnabled()) return ticketingClosed()
  if (!sameOrigin(request)) return ticketJson({ success: false }, 403)
  try {
    await revokeAdminToken(request)
    const response = ticketJson({ success: true })
    response.cookies.set('admin-token', '', {
      httpOnly: true,
      secure: process.env.NODE_ENV === 'production',
      sameSite: 'lax',
      path: '/',
      maxAge: 0,
    })
    return response
  } catch {
    return ticketJson({ success: false, error: 'Abmelden fehlgeschlagen. Bitte erneut versuchen.' }, 503)
  }
}
