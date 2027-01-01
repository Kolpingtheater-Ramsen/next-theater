import { ticketingClosed, ticketingEnabled } from '@/lib/ticketing'
import { getCloudflareContext } from '@opennextjs/cloudflare'
import { requireAdminAuth } from '@/lib/admin-auth'
import { readBody, ticketJson } from '@/lib/ticket-http'
import { MAX_CAPACITY } from '@/lib/tickets'

function parsePlay(body: Record<string, unknown>) {
  const { date, time, total_seats: capacity = 78 } = body
  const title = typeof body.title === 'string' ? body.title.trim() : ''
  const display = typeof body.display_date === 'string' ? body.display_date.trim() : ''
  if (!title || title.length > 120 || !display || display.length > 200 ||
      typeof capacity !== 'number' || !Number.isInteger(capacity) || capacity < 1 || capacity > MAX_CAPACITY ||
      typeof time !== 'string' || !/^([01]\d|2[0-3]):[0-5]\d$/.test(time) ||
      typeof date !== 'string' || !/^[1-9]\d{3}-\d{2}-\d{2}$/.test(date)) return null
  const day = new Date(date + 'T00:00:00Z')
  if (!Number.isFinite(day.getTime()) || day.toISOString().slice(0, 10) !== date) return null
  return { title, date, time, display, capacity }
}

export async function GET(request: Request) {
  if (!ticketingEnabled()) return ticketingClosed()
  try {
    if (!(await requireAdminAuth(request))) return ticketJson({ success: false, error: 'Bitte melde dich an.' }, 401)
    const result = await getCloudflareContext().env.DB.prepare(`
      SELECT p.id, p.title, p.date, p.time, p.display_date, p.total_seats, p.created_at,
        COUNT(b.id) AS booking_count
      FROM plays p LEFT JOIN bookings b ON p.id = b.play_id AND b.status != 'cancelled'
      GROUP BY p.id ORDER BY p.date, p.time
    `).all()
    return ticketJson({ success: true, plays: result.results || [] })
  } catch {
    return ticketJson({ success: false, error: 'Die Vorstellungen konnten nicht geladen werden.' }, 503)
  }
}

// The check and the write are one statement. Never cascade-delete a reservation
// that came in while the admin was editing the schedule or an unsynced pass.
const editable = `id = ? AND NOT EXISTS (
  SELECT 1 FROM bookings WHERE play_id = plays.id
    AND (status != 'cancelled' OR (wallet_issued = 1 AND wallet_sync_pending = 1))
)`

async function change(request: Request) {
  if (!ticketingEnabled()) return ticketingClosed()
  try {
    if (!(await requireAdminAuth(request))) return ticketJson({ success: false, error: 'Bitte melde dich an.' }, 401)
    const db = getCloudflareContext().env.DB
    const body = await readBody(request)
    const id = request.method === 'POST' ? `play-${crypto.randomUUID()}` : body.id
    if (typeof id !== 'string' || !id) return ticketJson({ success: false, error: 'Vorstellung fehlt.' }, 400)

    let statement
    if (request.method === 'DELETE') {
      statement = db.prepare(`DELETE FROM plays WHERE ${editable}`).bind(id)
    } else {
      const play = parsePlay(body)
      if (!play) return ticketJson({ success: false, error: 'Bitte prüfe Titel, Datum, Uhrzeit und Platzanzahl.' }, 400)
      const values = [play.title, play.date, play.time, play.display, play.capacity, id]
      statement = request.method === 'POST'
        ? db.prepare('INSERT INTO plays (title, date, time, display_date, total_seats, id) VALUES (?, ?, ?, ?, ?, ?)').bind(...values)
        : db.prepare(`UPDATE plays SET title = ?, date = ?, time = ?, display_date = ?, total_seats = ? WHERE ${editable}`).bind(...values)
    }
    const result = await statement.run()
    if (result.meta.changes) return ticketJson({ success: true, id })
    const found = await db.prepare('SELECT 1 FROM plays WHERE id = ?').bind(id).first()
    return found
      ? ticketJson({ success: false, error: 'Es gibt noch aktive Buchungen oder ausstehende Wallet-Stornierungen.' }, 409)
      : ticketJson({ success: false, error: 'Vorstellung nicht gefunden.' }, 404)
  } catch {
    return ticketJson({ success: false, error: 'Die Änderung konnte nicht gespeichert werden.' }, 503)
  }
}

export { change as POST, change as PUT, change as DELETE }
