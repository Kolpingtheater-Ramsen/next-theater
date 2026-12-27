import type { BookingWithSeats, Play } from '@/types/database'
import { admittedSeats, performanceStart, seatLabel } from './tickets'

// "Müller", "Mueller" and "MULLER" must all find the same guest at the door.
export function foldName(value: string) {
  return value.toLocaleLowerCase('de-DE')
    .normalize('NFD').replace(/[̀-ͯ]/g, '')
    .replace(/ß/g, 'ss')
    .replace(/([aou])e/g, '$1')
}

// Every word has to match, in any order: name, e-mail or a seat such as "C4".
export function matchesGuest(guest: Pick<BookingWithSeats, 'name' | 'email' | 'seats'>, query: string) {
  const text = foldName(`${guest.name} ${guest.email}`)
  const seats = guest.seats.map(seat => seatLabel(seat).toLowerCase())
  return query.trim().split(/\s+/).every(word =>
    text.includes(foldName(word)) || seats.includes(word.toLowerCase()))
}

export function byName(a: Pick<BookingWithSeats, 'name'>, b: Pick<BookingWithSeats, 'name'>) {
  return a.name.localeCompare(b.name, 'de')
}

// Late arrivals keep their performance selected until shortly after it ends.
const ADMISSION_WINDOW_MS = 75 * 60_000

export function currentPerformance<T extends Pick<Play, 'date' | 'time' | 'timezone'>>(plays: T[], now = Date.now()): T | undefined {
  const sorted = [...plays].sort((a, b) => performanceStart(a).getTime() - performanceStart(b).getTime())
  return sorted.find(play => performanceStart(play).getTime() + ADMISSION_WINDOW_MS > now) || sorted.at(-1)
}

export function guestCounts(bookings: Pick<BookingWithSeats, 'status' | 'seats' | 'checked_in_seats'>[]) {
  const counts = { bookings: 0, seats: 0, openBookings: 0, arrivedBookings: 0, arrivedSeats: 0 }
  for (const booking of bookings) {
    if (booking.status === 'cancelled') continue
    counts.bookings += 1
    counts.seats += booking.seats.length
    const present = admittedSeats(booking).length
    if (present < booking.seats.length) counts.openBookings += 1
    if (present) counts.arrivedBookings += 1
    counts.arrivedSeats += present
  }
  return counts
}

// D1's datetime('now') is UTC without a zone marker; browsers would read it as local time.
export function databaseTime(value: string) {
  return new Date(/[zZ]|[+-]\d\d:?\d\d$/.test(value) ? value : `${value.replace(' ', 'T')}Z`)
}

// Every performance keeps one colour on all admin pages, following its place in the schedule.
export function performanceColor(plays: Pick<Play, 'id' | 'date' | 'time'>[], playId: string) {
  const ordered = [...plays].sort((a, b) => `${a.date} ${a.time}`.localeCompare(`${b.date} ${b.time}`))
  const index = ordered.findIndex(play => play.id === playId)
  return index >= 0 && index < 8 ? `var(--perf-${index + 1})` : 'var(--admin-muted)'
}

export function shortPerformance(play: Pick<Play, 'date' | 'time'>) {
  const weekday = new Intl.DateTimeFormat('de-DE', { timeZone: 'UTC', weekday: 'short' }).format(new Date(`${play.date}T12:00:00Z`))
  return `${weekday.replace('.', '')} ${play.time}`
}

export function initials(name: string) {
  const words = name.replace(/\(.*?\)/g, '').split(/[\s-]+/).filter(Boolean)
  return `${words[0]?.[0] || '?'}${words.length > 1 ? words.at(-1)![0] : ''}`.toLocaleUpperCase('de-DE')
}

export function seatList(seats: number[]) {
  return [...seats].sort((a, b) => a - b).map(seatLabel).join(' ')
}
