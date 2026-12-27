import { BLOCKED_SEATS, SEATS_PER_ROW, seatLabel, seatNumbers } from '@/lib/tickets'
import './TicketSeatMap.css'

type Props = { capacity: number; seats: number[]; admission?: boolean; inside?: number[]; picked?: number[] }

export default function TicketSeatMap({ capacity, seats, admission = false, inside = [], picked = seats }: Props) {
  const layout = new Set(seatNumbers(capacity))
  const selected = seats.filter(seat => layout.has(seat)).sort((a, b) => a - b)
  if (!selected.length) return null

  const rows = Math.ceil((capacity + BLOCKED_SEATS.length) / SEATS_PER_ROW)
  const half = SEATS_PER_ROW / 2
  const description = selected.map(seat => {
    const side = seat % SEATS_PER_ROW < half ? 'links' : 'rechts'
    return `${seatLabel(seat)} ${side} vom Mittelgang`
  }).join(', ')

  function block(start: number) {
    return Array.from({ length: half }, (_, i) => {
      const seat = start + i
      if (!layout.has(seat)) return <span key={seat} />
      const label = seatLabel(seat)
      return selected.includes(seat)
        ? <strong key={seat} className='ticket-plan-seat' title={`${admission ? 'Reservierter Platz' : 'Dein Platz'} ${label}`}
            data-state={admission ? inside.includes(seat) ? 'inside' : picked.includes(seat) ? 'picked' : 'waiting' : undefined}>{label}</strong>
        : <span key={seat} className='ticket-plan-seat' title={`Platz ${label}`}>{seat % SEATS_PER_ROW + 1}</span>
    })
  }

  return (
    <figure className='ticket-plan'>
      {!admission && <figcaption>
        <h2>Hier sitzt du</h2>
        <span>{selected.map(seatLabel).join(' · ')}</span>
      </figcaption>}
      <div className='ticket-plan-grid' role='img' aria-label={`Saalplan mit Blick zur Bühne. Reihe A ist ganz vorn. ${description}.`}>
        <div className='ticket-plan-stage'>Bühne</div>
        {Array.from({ length: rows }, (_, row) => {
          const letter = String.fromCharCode(65 + row)
          return (
            <div className='ticket-plan-row' key={letter}>
              <span>{letter}</span>
              {block(row * SEATS_PER_ROW)}
              <span />
              {block(row * SEATS_PER_ROW + half)}
              <span>{letter}</span>
            </div>
          )
        })}
      </div>
    </figure>
  )
}
