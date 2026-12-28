import { databaseTime } from './admin-guests'
import { performanceStart, seatNumbers, SEATS_PER_ROW } from './tickets'

export type StatsPlay = { id: string; display_date: string; date: string; time: string; timezone: string | null; total_seats: number }
type SizeChange = { at: string; before: number; after: number }
type BookingHistory = {
  play_id: string; created_at: string; cancelled_at: string | null; changes: SizeChange[]
}
type ActiveBooking = BookingHistory & {
  status: 'confirmed' | 'checked_in'; checked_in_at: string | null
  seats: number[]; admissionTimes: string[]; guest: number; email_status: string; wallet: boolean
}
export type StatsBooking = ActiveBooking | (BookingHistory & { status: 'cancelled' })
export type StatsData = { plays: StatsPlay[]; bookings: StatsBooking[] }

// No names or addresses leave the server: "guest" is only a counter to tell people apart.
export async function loadStatsData(db: D1Database): Promise<StatsData> {
  const [plays, bookings] = await db.batch([
    db.prepare('SELECT id, display_date, date, time, timezone, total_seats FROM plays ORDER BY date, time'),
    db.prepare(`SELECT b.play_id, b.status, b.created_at, b.cancelled_at, b.checked_in_at, b.email_status, b.wallet_issued,
      b.seat_changes, CASE WHEN b.status <> 'cancelled' THEN lower(trim(b.email)) ELSE '' END AS email,
      (SELECT group_concat(COALESCE(s.checked_in_at, CASE WHEN b.status = 'checked_in' THEN b.checked_in_at END))
        FROM booked_seats s WHERE s.booking_id = b.id) AS times,
      (SELECT group_concat(s.seat_number) FROM booked_seats s WHERE s.booking_id = b.id) AS seats
      FROM bookings b ORDER BY b.created_at`),
  ])
  const guests = new Map<string, number>()
  type Row = Omit<BookingHistory, 'changes'> & {
    status: StatsBooking['status']; seat_changes: string; checked_in_at: string | null
    email: string; email_status: string; seats: string | null; times: string | null; wallet_issued: number
  }
  return {
    plays: plays.results as StatsPlay[],
    bookings: (bookings.results as Row[]).map(row => {
      const { play_id, created_at, cancelled_at, status, seat_changes, email, seats, times } = row
      const changes: SizeChange[] = JSON.parse(seat_changes)
      const history = { play_id, created_at, cancelled_at, changes }
      if (status === 'cancelled') return { ...history, status }
      if (!guests.has(email)) guests.set(email, guests.size + 1)
      return {
        ...history, status, guest: guests.get(email)!, wallet: !!row.wallet_issued,
        checked_in_at: row.checked_in_at, email_status: row.email_status,
        admissionTimes: times?.split(',') ?? [], seats: seats ? String(seats).split(',').map(Number) : [],
      }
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
function localTime(value: string | number) {
  const parts = Object.fromEntries(berlin.formatToParts(typeof value === 'string' ? databaseTime(value) : value).map(part => [part.type, part.value]))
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

// Replay changes in order, even within the same day. A performance can sell out
// and have seats available again by the evening.
function bookingHistory(scope: StatsPlay[], bookings: StatsBooking[], now: number) {
  const index = new Map(scope.map((play, i) => [play.id, i]))
  const performances = scope.map(() => ({
    firstFull: null as string | null, newSeats: 0, cancellations: 0, cancelledSeats: 0, unknownSizes: 0,
  }))
  const events: { time: number; play: number; delta: number; kind: 'booking' | 'edit' | 'cancel' }[] = []
  const sizes: number[] = []
  for (const booking of bookings) {
    const play = index.get(booking.play_id)!
    const own = performances[play]
    const changes = booking.changes ?? []
    const initial = changes[0]?.before ?? (booking.status === 'cancelled' ? 0 : booking.seats.length)
    if (initial) sizes.push(initial)
    events.push({ time: databaseTime(booking.created_at).getTime(), play, delta: initial, kind: 'booking' })
    for (const { at, before, after } of changes) {
      if (after > 0) events.push({ time: databaseTime(at).getTime(), play, delta: after - before, kind: 'edit' })
    }
    if (booking.status === 'cancelled') {
      own.cancellations++
      const last = changes.at(-1)
      // Old cancellations still have a booking date, even if the seat rows were lost.
      const released = last ? last.after || last.before : 0
      if (!released) own.unknownSizes++
      own.cancelledSeats += released
      const at = booking.cancelled_at ?? (last?.after === 0 ? last.at : null)
      if (at) events.push({ time: databaseTime(at).getTime(), play, delta: -released, kind: 'cancel' })
    }
  }

  const running = scope.map(() => 0)
  const days: {
    date: string; seats: number; bookings: number; cancellations: number
    added: number[]; released: number; cumulative: number[]
  }[] = []
  let newBookings = 0
  let nextDay: number | undefined
  // Releases first on timestamp ties so simultaneous rebooking cannot overfill the room.
  events.sort((a, b) => a.time - b.time || a.delta - b.delta)
  for (const { time, play, delta, kind } of events) {
    const date = localTime(time).date
    const currentDay = dayNumber(date)
    // Include quiet days so that the time axis is continuous.
    for (let day = nextDay ?? currentDay; day <= currentDay; day++) {
      days.push({
        date: new Date(day * 86_400_000).toISOString().slice(0, 10),
        seats: 0, bookings: 0, cancellations: 0, added: scope.map(() => 0), released: 0, cumulative: [...running],
      })
    }
    nextDay = currentDay + 1
    const day = days.at(-1)!
    const own = performances[play]
    if (kind === 'booking') day.bookings++
    if (kind === 'cancel') day.cancellations++
    if (delta > 0) {
      day.added[play] += delta
      day.seats += delta
    } else day.released -= delta
    running[play] += delta
    day.cumulative[play] = running[play]
    if (running[play] === scope[play].total_seats && !own.firstFull) own.firstFull = date
    if (time <= now && now - time < 86_400_000) {
      if (kind === 'booking') newBookings++
      own.newSeats += Math.max(0, delta)
    }
  }
  return { performances, days, sizes, newBookings }
}

export function summarize({ plays, bookings }: StatsData, playId = 'all', now = Date.now()) {
  const scope = playId === 'all' ? plays : plays.filter(play => play.id === playId)
  const inScope = new Set(scope.map(play => play.id))
  const all = bookings.filter(booking => inScope.has(booking.play_id))
  const active = all.filter(booking => booking.status !== 'cancelled')
  const present = (booking: ActiveBooking) => booking.status === 'checked_in' ? booking.seats.length : booking.admissionTimes.length
  const arrivedSeats = sum(active, present)
  const { performances, days, sizes, newBookings } = bookingHistory(scope, all, now)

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
    newBookings,
    newSeats: sum(performances, play => play.newSeats),
    arrivedSeats,
    arrivalRate: ratio(arrivedSeats, seats),
    cancellations: all.length - active.length,
    cancelledSeats: sum(performances, play => play.cancelledSeats),
    addedSeats: sum(days, day => day.seats),
    releasedSeats: sum(days, day => day.released),
    unknownSizes: sum(performances, play => play.unknownSizes),
    cancellationRate: ratio(all.length - active.length, all.length),
    wallet: active.filter(booking => booking.wallet).length,
    walletRate: ratio(active.filter(booking => booking.wallet).length, active.length),
    mailSent: active.filter(booking => booking.email_status === 'sent').length,
    mailFailed: active.filter(booking => booking.email_status === 'failed').length,
  }

  const perPlay = scope.map((play, index) => {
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
      ...performances[index],
    }
  })

  const hours = Array.from({ length: 24 }, (_, hour) => ({ hour, bookings: 0 }))
  const weekdays = WEEKDAYS.map(label => ({ label, bookings: 0 }))
  const heat = WEEKDAYS.map(() => Array<number>(12).fill(0))
  const leadTimes = LEAD_BINS.map(([label]) => ({ label, bookings: 0 }))
  const showDates = new Map(scope.map(play => [play.id, dayNumber(play.date)]))
  for (const booking of all) {
    const time = localTime(booking.created_at)
    hours[time.hour].bookings += 1
    weekdays[time.weekday].bookings += 1
    heat[time.weekday][time.hour >> 1] += 1
    const lead = Math.max(0, showDates.get(booking.play_id)! - dayNumber(time.date))
    leadTimes[LEAD_BINS.findIndex(([, upTo]) => lead <= upTo)].bookings += 1
  }

  const largest = Math.max(5, ...sizes)
  const groupSizes = Array.from({ length: largest }, (_, index) => {
    const own = sizes.filter(size => size === index + 1)
    return { size: index + 1, bookings: own.length, seats: own.length * (index + 1) }
  })

  // How often each chair is taken across the performances in view.
  const seatUse = new Map<number, number>()
  for (const booking of active) for (const seat of booking.seats) seatUse.set(seat, (seatUse.get(seat) || 0) + 1)
  const layouts = scope.map(play => new Set(seatNumbers(play.total_seats)))
  const positions = Math.max(-1, ...layouts.map(layout => Math.max(-1, ...layout))) + 1
  const rows = Array.from({ length: Math.ceil(positions / SEATS_PER_ROW) }, (_, row) => {
    let taken = 0, available = 0
    for (let seat = row * SEATS_PER_ROW; seat < (row + 1) * SEATS_PER_ROW; seat++) {
      available += layouts.filter(layout => layout.has(seat)).length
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
