import type { D1Database } from '@/types/env'

export type AdminStats = {
  summary: { bookings: number; seats: number; arrivedGuests: number; cancellations: number; avgGroupSize: number }
  days: { date: string; seats: number }[]
  plays: {
    play_id: string; display_date: string; total_seats: number
    bookings: number; seats: number; arrived_guests: number; cancellations: number
  }[]
}

// One row per booking before aggregating: joining seats directly would count a booking once per seat.
const PER_BOOKING = `SELECT b.id, b.play_id, b.status, date(b.created_at) AS date,
  (SELECT COUNT(*) FROM booked_seats s WHERE s.booking_id = b.id) AS seats FROM bookings b`

export async function loadAdminStats(db: D1Database): Promise<AdminStats> {
  const [summary, days, plays] = await db.batch([
    db.prepare(`SELECT
      COUNT(CASE WHEN status != 'cancelled' THEN 1 END) AS bookings,
      COALESCE(SUM(CASE WHEN status != 'cancelled' THEN seats END), 0) AS seats,
      COALESCE(SUM(CASE WHEN status = 'checked_in' THEN seats END), 0) AS arrivedGuests,
      COUNT(CASE WHEN status = 'cancelled' THEN 1 END) AS cancellations,
      COALESCE(AVG(CASE WHEN status != 'cancelled' THEN seats END), 0) AS avgGroupSize
      FROM (${PER_BOOKING})`),
    db.prepare(`SELECT date, SUM(seats) AS seats FROM (${PER_BOOKING})
      WHERE status != 'cancelled' GROUP BY date ORDER BY date`),
    db.prepare(`SELECT p.id AS play_id, p.display_date, p.total_seats,
      COUNT(CASE WHEN b.status != 'cancelled' THEN 1 END) AS bookings,
      COALESCE(SUM(CASE WHEN b.status != 'cancelled' THEN b.seats END), 0) AS seats,
      COALESCE(SUM(CASE WHEN b.status = 'checked_in' THEN b.seats END), 0) AS arrived_guests,
      COUNT(CASE WHEN b.status = 'cancelled' THEN 1 END) AS cancellations
      FROM plays p LEFT JOIN (${PER_BOOKING}) b ON b.play_id = p.id
      GROUP BY p.id ORDER BY p.date, p.time`),
  ])
  return {
    summary: summary.results![0] as AdminStats['summary'],
    days: days.results as AdminStats['days'],
    plays: plays.results as AdminStats['plays'],
  }
}
