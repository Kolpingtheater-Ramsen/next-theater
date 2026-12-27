'use client'

import type { BookingWithSeats } from '@/types/database'
import { admittedSeats, SEATS_PER_ROW, seatLabel, seatNumbers } from '@/lib/tickets'

type Props = {
  capacity: number
  bookings: BookingWithSeats[]
  color: string
  onSelect: (bookingId: string) => void
}

export default function SeatMap({ capacity, bookings, color, onSelect }: Props) {
  const taken = new Map<number, BookingWithSeats>()
  for (const booking of bookings) {
    if (booking.status !== 'cancelled') for (const seat of booking.seats) taken.set(seat, booking)
  }
  const layout = new Set(seatNumbers(capacity))
  const rows = Math.ceil((Math.max(-1, ...layout) + 1) / SEATS_PER_ROW)

  return (
    <div className='admin-seatmap' style={{ '--c': color } as React.CSSProperties}>
      <p className='admin-stage'>Bühne</p>
      {Array.from({ length: rows }, (_, row) => (
        <div key={row} className='admin-seatrow'>
          <span aria-hidden='true'>{String.fromCharCode(65 + row)}</span>
          {Array.from({ length: SEATS_PER_ROW }, (_, column) => {
            const seat = row * SEATS_PER_ROW + column
            if (!layout.has(seat)) return <i key={seat} />
            const booking = taken.get(seat)
            const state = !booking ? 'free' : admittedSeats(booking).includes(seat) ? 'in' : 'reserved'
            const label = booking
              ? `${seatLabel(seat)}: ${booking.name}, ${state === 'in' ? 'ist da' : 'noch nicht da'}`
              : `${seatLabel(seat)}: frei`
            return (
              <button key={seat} type='button' data-state={state} aria-label={label} title={label}
                disabled={!booking} onClick={() => booking && onSelect(booking.id)}>{column + 1}</button>
            )
          })}
        </div>
      ))}
      <ul className='admin-legend'>
        <li><i data-state='free' />frei</li>
        <li><i data-state='reserved' />reserviert</li>
        <li><i data-state='in' />da</li>
      </ul>
    </div>
  )
}
