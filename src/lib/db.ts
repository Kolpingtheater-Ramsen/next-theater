import type { Play, Booking, BookingWithSeats, PlayWithAvailability } from '@/types/database'
import { admittedSeats, hasStarted } from './tickets'

export async function getAllPlaysWithAvailability(db: D1Database): Promise<PlayWithAvailability[]> {
  const result = await db.prepare(`SELECT p.*, COUNT(bs.seat_number) as booked_seats,
    (p.total_seats - COUNT(bs.seat_number)) as available_seats
    FROM plays p LEFT JOIN booked_seats bs ON p.id = bs.play_id
    WHERE p.published = 1 GROUP BY p.id ORDER BY p.date, p.time`).all<PlayWithAvailability>()
  return (result.results || []).filter(play => !hasStarted(play)).map(play => ({
    ...play, available_seats: Math.max(0, play.available_seats), is_sold_out: play.available_seats <= 0,
  }))
}

export async function getPlayById(db: D1Database, id: string): Promise<Play | null> {
  return db.prepare('SELECT * FROM plays WHERE id = ?').bind(id).first<Play>()
}

export async function getBookedSeatsForPlay(db: D1Database, id: string): Promise<number[]> {
  const result = await db.prepare('SELECT seat_number FROM booked_seats WHERE play_id = ? ORDER BY seat_number').bind(id).all<{seat_number: number}>()
  return (result.results || []).map(row => row.seat_number)
}

export async function getBookingById(db: D1Database, id: string): Promise<BookingWithSeats | null> {
  // One transactional snapshot: a concurrent edit must not combine an old
  // status/version with new seats in the ticket or Google Wallet pass.
  const [bookingRows, seatRows, playRows] = await db.batch([
    db.prepare('SELECT * FROM bookings WHERE id = ?').bind(id),
    db.prepare('SELECT seat_number, checked_in_at FROM booked_seats WHERE booking_id = ? ORDER BY seat_number').bind(id),
    db.prepare('SELECT * FROM plays WHERE id = (SELECT play_id FROM bookings WHERE id = ?)').bind(id),
  ])
  const booking = bookingRows.results?.[0] as Booking | undefined
  if (!booking) return null
  const play = playRows.results?.[0] as Play | undefined
  const rows = seatRows.results as { seat_number: number; checked_in_at: string | null }[] || []
  const seats = rows.map(row => row.seat_number)
  const checked_in_seats = booking.status === 'checked_in' ? seats : rows.filter(row => row.checked_in_at).map(row => row.seat_number)
  return { ...booking, seats, checked_in_seats, ...(play && { play }) }
}

// Only change the seats in this request. A stale scanner must never admit a second group.
export async function changeAdmission(db: D1Database, booking: BookingWithSeats, entering: boolean, seats: number[]) {
  const inside = new Set(admittedSeats(booking))
  if (booking.status === 'cancelled' || !seats.length || new Set(seats).size !== seats.length ||
    seats.some(seat => !booking.seats.includes(seat) || inside.has(seat) === entering)) return false
  for (const seat of seats) {
    if (entering) inside.add(seat)
    else inside.delete(seat)
  }
  const status = inside.size === booking.seats.length ? 'checked_in' : 'confirmed'
  const version = booking.version ?? 0
  const guard = "id = ? AND version = ? AND status IN ('confirmed','checked_in')"
  const legacyTime = booking.status === 'checked_in' ? booking.checked_in_at : null
  const results = await db.batch([
    db.prepare(`UPDATE booked_seats SET checked_in_at = CASE
      WHEN seat_number IN (SELECT value FROM json_each(?)) THEN COALESCE(checked_in_at, ?, datetime('now'))
      ELSE NULL END WHERE booking_id = ? AND EXISTS (SELECT 1 FROM bookings WHERE ${guard})`)
      .bind(JSON.stringify([...inside]), legacyTime, booking.id, booking.id, version),
    db.prepare(`UPDATE bookings SET status = ?,
      checked_in_at = (SELECT MAX(checked_in_at) FROM booked_seats WHERE booking_id = ?),
      version = version + 1, wallet_sync_pending = 1 WHERE ${guard}`)
      .bind(status, booking.id, booking.id, version),
  ])
  return !!results[1].meta.changes
}

export async function getBookingByRequestKey(db: D1Database, key: string) {
  const row = await db.prepare('SELECT id FROM bookings WHERE request_key = ?').bind(key).first<{ id: string }>()
  return row ? getBookingById(db, row.id) : null
}

export type BookingFailure = 'seat_conflict' | 'duplicate_booking' | 'request_conflict' | 'changed' | 'database'
export function bookingFailure(error: unknown): BookingFailure {
  const text = error instanceof Error ? `${error.message} ${String(error.cause || '')}` : String(error)
  if (text.includes('duplicate_booking')) return 'duplicate_booking'
  if (text.includes('booked_seats.play_id')) return 'seat_conflict'
  if (text.includes('bookings.request_key')) return 'request_conflict'
  return 'database'
}

export async function createBooking(db: D1Database, data: {
  id: string; play: Play; name: string; email: string; seats: number[]; requestKey: string; admissionToken: string
}): Promise<{ success: boolean; error?: BookingFailure }> {
  const { play } = data
  try {
    // Recheck the schedule and capacity when acquiring the seats. An admin
    // may have moved or removed an empty performance since validation.
    const [insert] = await db.batch([
      db.prepare(`INSERT INTO bookings (id,play_id,name,email,status,admission_token,request_key,email_status)
        SELECT ?,id,?,?,'confirmed',?,?,'pending' FROM plays
        WHERE id = ? AND published = 1 AND booking_open = 1 AND title = ? AND date = ?
          AND time = ? AND display_date = ? AND total_seats = ?`)
        .bind(data.id, data.name, data.email, data.admissionToken, data.requestKey,
          play.id, play.title, play.date, play.time, play.display_date, play.total_seats),
      ...data.seats.map(seat => db.prepare(`INSERT INTO booked_seats (booking_id,play_id,seat_number)
        SELECT id,play_id,? FROM bookings WHERE id = ? AND request_key = ?`).bind(seat, data.id, data.requestKey)),
    ])
    return insert.meta.changes ? { success: true } : { success: false, error: 'changed' }
  } catch (error) { return { success: false, error: bookingFailure(error) } }
}

// The version guard on the same UPDATE makes the old size from getBookingById
// valid for this change. A stale request or a failed seat allocation records nothing.
const recordSizeChange = `seat_changes = CASE WHEN ?1 = ?2 THEN seat_changes
  ELSE json_insert(seat_changes, '$[#]', json_object('at', datetime('now'), 'before', ?1, 'after', ?2)) END`

export async function updateBookingSeats(db: D1Database, booking: BookingWithSeats, seats: number[]) {
  const version = booking.version || 0
  const allowed = `EXISTS (SELECT 1 FROM bookings WHERE id = ? AND status = 'confirmed' AND checked_in_at IS NULL AND version = ?)`
  try {
    const results = await db.batch([
      db.prepare(`DELETE FROM booked_seats WHERE booking_id = ? AND ${allowed}`).bind(booking.id,booking.id,version),
      ...seats.map(seat => db.prepare(`INSERT INTO booked_seats (booking_id,play_id,seat_number) SELECT ?,?,? WHERE ${allowed}`)
        .bind(booking.id,booking.play_id,seat,booking.id,version)),
      db.prepare(`UPDATE bookings SET version = version + 1, wallet_sync_pending = 1, ${recordSizeChange}
        WHERE id = ?3 AND status = 'confirmed' AND checked_in_at IS NULL AND version = ?4`)
        .bind(booking.seats.length, seats.length, booking.id, version),
    ])
    return { success: !!results.at(-1)?.meta.changes, error: 'changed' as BookingFailure }
  } catch (error) { return { success: false, error: bookingFailure(error) } }
}

export async function cancelBooking(db: D1Database, booking: BookingWithSeats) {
  const version = booking.version || 0
  const results = await db.batch([
    db.prepare(`UPDATE bookings SET status = 'cancelled', cancelled_at = datetime('now'), version = version + 1,
      wallet_sync_pending = 1, ${recordSizeChange}
      WHERE id = ?3 AND status = 'confirmed' AND checked_in_at IS NULL AND version = ?4`)
      .bind(booking.seats.length, 0, booking.id, version),
    db.prepare(`DELETE FROM booked_seats WHERE booking_id = ? AND EXISTS
      (SELECT 1 FROM bookings WHERE id = ? AND status = 'cancelled' AND version = ?)`).bind(booking.id,booking.id,version + 1),
  ])
  return { success: !!results[0].meta.changes }
}

// Removes a cancelled booking for good, so test entries leave the statistics.
// A saved Wallet pass must have received the cancellation first, or it would stay valid on the phone.
export async function deleteCancelledBooking(db: D1Database, id: string) {
  const result = await db.prepare(`DELETE FROM bookings WHERE id = ? AND status = 'cancelled'
    AND NOT (wallet_issued = 1 AND wallet_sync_pending = 1)`).bind(id).run()
  return !!result.meta.changes
}
