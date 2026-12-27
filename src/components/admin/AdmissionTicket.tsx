'use client'

import { useState } from 'react'
import type { BookingWithSeats } from '@/types/database'
import { admittedSeats, seatLabel } from '@/lib/tickets'
import { databaseTime } from '@/lib/admin-guests'
import TicketSeatMap from '@/components/booking/TicketSeatMap'

type Props = {
  booking: BookingWithSeats
  capacity?: number
  wrongShow: boolean
  busy: boolean
  error: string
  onSave: (entering: boolean, seats: number[]) => void
}

export default function AdmissionTicket({ booking, capacity, wrongShow, busy, error, onSave }: Props) {
  const { version } = booking
  const [choice, setChoice] = useState({ version, correcting: false, seats: null as number[] | null })
  const correcting = choice.version === version && choice.correcting
  const seats = [...booking.seats].sort((a, b) => a - b)
  const inside = admittedSeats(booking)
  const waiting = seats.filter(seat => !inside.includes(seat))
  const options = correcting ? seats.filter(seat => inside.includes(seat)) : waiting
  // After a write or an update from another scanner, require a fresh selection.
  const picked = choice.version === version ? choice.seats ?? options : []
  const setSelection = (seats: number[]) => setChoice({ version, correcting, seats })
  const cancelled = booking.status === 'cancelled'
  const full = booking.status === 'checked_in'
  const progress = `${inside.length}/${seats.length} da`
  const verdict = cancelled ? 'Storniert' : wrongShow ? 'Andere Vorstellung' : full ? 'Schon drin' : inside.length ? 'Teilweise da' : 'Gültig'
  const tone = cancelled ? 'bad' : wrongShow || full ? 'warn' : 'ok'

  function toggle(seat: number) {
    setSelection(picked.includes(seat) ? picked.filter(id => id !== seat) : [...picked, seat])
  }

  return <>
    <div className='admin-verdict' data-tone={tone} role='status'>
      <strong>{verdict}</strong>
      <span>{cancelled ? 'Kein Einlass' : `${progress} · ${waiting.length} offen`}</span>
    </div>
    <p className='admin-sheet-name'>{booking.name}</p>
    <p className='admin-muted'>{booking.play?.display_date}
      {booking.checked_in_at && ` · Einlass ${databaseTime(booking.checked_in_at).toLocaleTimeString('de-DE', { hour: '2-digit', minute: '2-digit' })} Uhr`}
    </p>
    {!cancelled && seats.length > 0 && <>
      <div className='admin-admission-seats' role='group' aria-label='Reservierte Plätze'>
        {seats.map(seat => {
          const present = inside.includes(seat)
          const selected = picked.includes(seat)
          return <button type='button' key={seat} disabled={busy || !options.includes(seat)}
            data-inside={present} aria-pressed={selected} onClick={() => toggle(seat)}
            aria-label={`Platz ${seatLabel(seat)}, ${present ? 'schon da' : 'offen'}`}>
            {present && '✓ '}{seatLabel(seat)}
          </button>
        })}
      </div>
      {capacity && <TicketSeatMap admission capacity={capacity} seats={seats} inside={inside} picked={picked} />}
      {error && <p role='alert' className='admin-error'>{error}</p>}
      <div className='admin-admission-controls'>
        {options.length > 1 && <div className='admin-admission-count' role='group' aria-label='Anzahl auswählen'>
          <span>{correcting ? 'Zurück' : 'Jetzt rein'}</span>
          {options.map((seat, index) => <button key={seat} type='button' disabled={busy}
            aria-pressed={picked.length === index + 1} onClick={() => setSelection(options.slice(0, index + 1))}>
            {index + 1}
          </button>)}
        </div>}
        <div className='admin-sheet-actions'>
          {inside.length > 0 && (
            <button type='button' className='admin-button' disabled={busy} onClick={() => {
              setChoice({ version, correcting: !correcting, seats: null })
            }}>{correcting ? 'Abbrechen' : 'Einlass korrigieren'}</button>
          )}
          {options.length > 0 && <button type='button' disabled={busy || !picked.length}
            className={`admin-button ${correcting ? 'admin-button-danger' : wrongShow ? '' : 'admin-button-go'}`}
            onClick={() => onSave(!correcting, picked)}>
            {busy ? 'Speichert …' : !picked.length ? 'Plätze wählen' : correcting ? `${picked.length} zurücknehmen` :
              `${wrongShow ? 'Trotzdem ' : ''}${picked.length} einlassen`}
          </button>}
        </div>
      </div>
    </>}
  </>
}
