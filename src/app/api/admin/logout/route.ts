import { revokeAdminToken } from '@/lib/admin-auth'
import { sameOrigin, ticketJson } from '@/lib/ticket-http'

export const runtime = 'edge'

export async function POST(request: Request) {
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
