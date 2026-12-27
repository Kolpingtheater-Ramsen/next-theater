import type { D1Database } from '@/types/env'
import { databaseTime } from './admin-guests'
import { BLOCKED_SEATS, performanceStart, SEATS_PER_ROW } from './tickets'

export type StatsPlay = { id: string; display_date: string; date: string; time: string; timezone: string | null; total_seats: number }
export type StatsBooking = {
  play_id: string; status: 'confirmed' | 'cancelled' | 'checked_in'
  created_at: string; cancelled_at: string | null; checked_in_at: string | null
  seats: number[]; admissionTimes: string[]; guest: number; email_status: string; wallet: boolean
}
export type StatsData = { plays: StatsPlay[]; bookings: StatsBooking[] }

// No names or addresses leave the server: "guest" is only a counter to tell people apart.
export async function loadStatsData(db: D1Database): Promise<StatsData> {
  const [plays, bookings] = await db.batch([
    db.prepare('SELECT id, display_date, date, time, timezone, total_seats FROM plays ORDER BY date, time'),
    db.prepare(`SELECT b.play_id, b.status, b.created_at, b.cancelled_at, b.checked_in_at, b.email_status, b.wallet_issued,
      lower(trim(b.email)) AS email,
      (SELECT group_concat(COALESCE(s.checked_in_at, CASE WHEN b.status = 'checked_in' THEN b.checked_in_at END))
        FROM booked_seats s WHERE s.booking_id = b.id) AS times,
      (SELECT group_concat(s.seat_number) FROM booked_seats s WHERE s.booking_id = b.id) AS seats
      FROM bookings b ORDER BY b.created_at`),
  ])
  const guests = new Map<string, number>()
  type Row = Omit<StatsBooking, 'seats' | 'guest' | 'wallet' | 'admissionTimes'> & { email: string; seats: string | null; times: string | null; wallet_issued: number }
  return {
    plays: plays.results as StatsPlay[],
    bookings: (bookings.results as Row[]).map(({ email, seats, times, wallet_issued, ...row }) => {
      if (!guests.has(email)) guests.set(email, guests.size + 1)
      return { ...row, guest: guests.get(email)!, wallet: !!wallet_issued, admissionTimes: times?.split(',') ?? [], seats: seats ? String(seats).split(',').map(Number) : [] }
    }),
  }
}

export const WEEKDAYS = ['Mo', 'Di', 'Mi', 'Do', 'Fr', 'Sa', 'So']
const LEAD_BINS: [string, number][] = [['0–1', 1], ['2–6', 6], ['7–13', 13], ['14–20', 20], ['21–27', 27], ['28+', Infinity]]
const ARRIVAL_STEP = 5
const ARRIVAL_FIRST = -60
const ARRIVAL_LAST = 30

const berlin = new Intl.DateTimeFormat('en-GB', {
  timeZone: 'Europe/Berlin', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', hourCycle: 'h23',
})

// Days and hours as people at the theatre experienced them, not in the database's UTC.
function localTime(value: string) {
  const parts = Object.fromEntries(berlin.formatToParts(databaseTime(value)).map(part => [part.type, part.value]))
  const date = `${parts.year}-${parts.month}-${parts.day}`
  return { date, hour: Number(parts.hour), weekday: (new Date(`${date}T12:00:00Z`).getUTCDay() + 6) % 7 }
}

const dayNumber = (date: string) => Math.floor(Date.parse(`${date}T12:00:00Z`) / 86_400_000)
const ratio = (part: number, whole: number) => whole ? part / whole : 0
const sum = <T>(items: T[], value: (item: T) => number) => items.reduce((total, item) => total + value(item), 0)

function median(values: number[]) {
  if (!values.length) return null
  const sorted = [...values].sort((a, b) => a - b)
  const middle = sorted.length >> 1
  return sorted.length % 2 ? sorted[middle] : (sorted[middle - 1] + sorted[middle]) / 2
}

export function summarize({ plays, bookings }: StatsData, playId = 'all', now = Date.now()) {
  const scope = playId === 'all' ? plays : plays.filter(play => play.id === playId)
  const inScope = new Set(scope.map(play => play.id))
  const all = bookings.filter(booking => inScope.has(booking.play_id))
  const active = all.filter(booking => booking.status !== 'cancelled')
  const present = (booking: StatsBooking) => booking.status === 'checked_in' ? booking.seats.length : booking.admissionTimes.length
  const arrivedSeats = sum(active, present)
  const recent = active.filter(booking => now - databaseTime(booking.created_at).getTime() < 86_400_000)

  const seats = sum(active, booking => booking.seats.length)
  const capacity = sum(scope, play => play.total_seats)
  const perGuest = new Map<number, number>()
  for (const booking of active) perGuest.set(booking.guest, (perGuest.get(booking.guest) || 0) + 1)

  const totals = {
    bookings: active.length,
    seats,
    capacity,
    free: Math.max(0, capacity - seats),
    occupancy: ratio(seats, capacity),
    avgGroup: ratio(seats, active.length),
    medianGroup: median(active.map(booking => booking.seats.length)) ?? 0,
    guests: perGuest.size,
    repeatGuests: [...perGuest.values()].filter(count => count > 1).length,
    newBookings: recent.length,
    newSeats: sum(recent, booking => booking.seats.length),
    arrivedSeats,
    arrivalRate: ratio(arrivedSeats, seats),
    cancellations: all.length - active.length,
    cancellationRate: ratio(all.length - active.length, all.length),
    wallet: active.filter(booking => booking.wallet).length,
    walletRate: ratio(active.filter(booking => booking.wallet).length, active.length),
    mailSent: active.filter(booking => booking.email_status === 'sent').length,
    mailFailed: active.filter(booking => booking.email_status === 'failed').length,
  }

  const perPlay = scope.map(play => {
    const own = active.filter(booking => booking.play_id === play.id)
    const taken = sum(own, booking => booking.seats.length)
    const here = sum(own, present)
    return {
      id: play.id,
      label: play.display_date,
      total: play.total_seats,
      bookings: own.length,
      seats: taken,
      free: Math.max(0, play.total_seats - taken),
      occupancy: ratio(taken, play.total_seats),
      avgGroup: ratio(taken, own.length),
      arrived: here,
      expected: Math.max(0, taken - here),
      cancellations: all.filter(booking => booking.play_id === play.id && booking.status === 'cancelled').length,
      newSeats: sum(recent.filter(booking => booking.play_id === play.id), booking => booking.seats.length),
    }
  })

  // One entry per calendar day, also the quiet ones; otherwise the time axis lies.
  const created = all.map(booking => ({ booking, day: dayNumber(localTime(booking.created_at).date) }))
  const cancelledDays = all.filter(booking => booking.cancelled_at).map(booking => dayNumber(localTime(booking.cancelled_at!).date))
  const days: { date: string; seats: number; bookings: number; cancellations: number; added: number[]; cumulative: number[] }[] = []
  if (created.length) {
    const first = Math.min(...created.map(item => item.day))
    const last = Math.max(...created.map(item => item.day), ...cancelledDays)
    const running = scope.map(() => 0)
    for (let day = first; day <= last; day++) {
      const own = created.filter(item => item.day === day && item.booking.status !== 'cancelled').map(item => item.booking)
      const added = scope.map(play => sum(own.filter(booking => booking.play_id === play.id), booking => booking.seats.length))
      added.forEach((value, index) => { running[index] += value })
      days.push({
        date: new Date(day * 86_400_000).toISOString().slice(0, 10),
        seats: sum(added, value => value),
        bookings: own.length,
        cancellations: cancelledDays.filter(value => value === day).length,
        added,
        cumulative: [...running],
      })
    }
  }

  const hours = Array.from({ length: 24 }, (_, hour) => ({ hour, bookings: 0 }))
  const weekdays = WEEKDAYS.map(label => ({ label, bookings: 0 }))
  const heat = WEEKDAYS.map(() => Array<number>(12).fill(0))
  const leadTimes = LEAD_BINS.map(([label]) => ({ label, bookings: 0 }))
  const showDates = new Map(scope.map(play => [play.id, dayNumber(play.date)]))
  for (const booking of active) {
    const time = localTime(booking.created_at)
    hours[time.hour].bookings += 1
    weekdays[time.weekday].bookings += 1
    heat[time.weekday][time.hour >> 1] += 1
    const lead = Math.max(0, showDates.get(booking.play_id)! - dayNumber(time.date))
    leadTimes[LEAD_BINS.findIndex(([, upTo]) => lead <= upTo)].bookings += 1
  }

  const largest = Math.max(5, ...active.map(booking => booking.seats.length))
  const groupSizes = Array.from({ length: largest }, (_, index) => {
    const own = active.filter(booking => booking.seats.length === index + 1)
    return { size: index + 1, bookings: own.length, seats: own.length * (index + 1) }
  })

  // How often each chair is taken across the performances in view.
  const seatUse = new Map<number, number>()
  for (const booking of active) for (const seat of booking.seats) seatUse.set(seat, (seatUse.get(seat) || 0) + 1)
  const positions = Math.max(0, ...scope.map(play => play.total_seats + BLOCKED_SEATS.length))
  const rows = Array.from({ length: Math.ceil(positions / SEATS_PER_ROW) }, (_, row) => {
    let taken = 0, available = 0
    for (let seat = row * SEATS_PER_ROW; seat < (row + 1) * SEATS_PER_ROW; seat++) {
      if (BLOCKED_SEATS.includes(seat)) continue
      available += scope.filter(play => seat < play.total_seats + BLOCKED_SEATS.length).length
      taken += seatUse.get(seat) || 0
    }
    return { row: String.fromCharCode(65 + row), taken, available, share: ratio(taken, available) }
  })

  const starts = new Map(scope.map(play => [play.id, performanceStart({ ...play, timezone: play.timezone || undefined }).getTime()]))
  const minutes: number[] = []
  const arrivals = Array.from({ length: (ARRIVAL_LAST - ARRIVAL_FIRST) / ARRIVAL_STEP + 1 }, (_, index) => ({
    from: ARRIVAL_FIRST + index * ARRIVAL_STEP, guests: 0,
  }))
  for (const booking of active) for (const time of booking.admissionTimes) {
    const offset = (databaseTime(time).getTime() - starts.get(booking.play_id)!) / 60_000
    minutes.push(offset)
    // Everything earlier or later than the window is collected in the outer bars.
    const index = Math.floor((offset - ARRIVAL_FIRST) / ARRIVAL_STEP)
    arrivals[Math.min(arrivals.length - 1, Math.max(0, index))].guests += 1
  }

  return {
    totals, perPlay, days, hours, weekdays, heat, leadTimes, groupSizes, rows, seatUse, positions,
    arrivals: { bins: arrivals, median: median(minutes), early: ratio(minutes.filter(value => value <= 0).length, minutes.length), guests: minutes.length },
  }
}

export type Stats = ReturnType<typeof summarize>
