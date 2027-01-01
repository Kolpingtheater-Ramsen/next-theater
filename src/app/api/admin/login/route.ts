import { ticketingClosed, ticketingEnabled } from '@/lib/ticketing'
import { getCloudflareContext } from '@opennextjs/cloudflare'
import { verifyAdminPassword, createAdminSession } from '@/lib/admin-auth'
import { readBody, sameOrigin, rateLimit, ticketJson } from '@/lib/ticket-http'

export async function POST(request: Request) {
  if (!ticketingEnabled()) return ticketingClosed()
  try {
    if (!sameOrigin(request)) return ticketJson({ success: false, error: 'Ungültige Anfrage.' }, 403)
    const { password, remember } = await readBody(request)
    if (typeof password !== 'string' || password.length > 256 || !password) {
      return ticketJson({ success: false, error: 'Bitte das Passwort eingeben.' }, 400)
    }

    const { env } = getCloudflareContext()
    if (!env.ADMIN_PASSWORD_HASH) return ticketJson({ success: false, error: 'Admin-Zugang nicht eingerichtet.' }, 503)
    if (!(await rateLimit(env.DB, `login:${request.headers.get('cf-connecting-ip') || 'local'}`, 10, 900))) {
      return ticketJson({ success: false, error: 'Zu viele Versuche. Bitte in 15 Minuten erneut versuchen.' }, 429)
    }
    if (!(await verifyAdminPassword(password, env.ADMIN_PASSWORD_HASH))) {
      return ticketJson({ success: false, error: 'Das Passwort ist nicht korrekt.' }, 401)
    }

    const { token, maxAge } = await createAdminSession(env.DB, remember === true)
    const response = ticketJson({ success: true, message: 'Angemeldet' })
    response.cookies.set('admin-token', token, {
      httpOnly: true,
      secure: process.env.NODE_ENV === 'production',
      sameSite: 'lax',
      path: '/',
      maxAge,
    })
    return response
  } catch {
    console.error('Admin login failed')
    return ticketJson({ success: false, error: 'Anmeldung fehlgeschlagen.' }, 503)
  }
}
