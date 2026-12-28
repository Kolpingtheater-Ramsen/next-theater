'use client'

import { useCallback, useEffect, useState } from 'react'
import type { BookingWithSeats } from '@/types/database'
import AdminSheet from '@/components/admin/AdminSheet'
import PerformancePicker from '@/components/admin/PerformancePicker'
import SeatMap from '@/components/admin/SeatMap'
import TicketScanner from '@/components/admin/TicketScanner'
import AdmissionTicket from '@/components/admin/AdmissionTicket'
import { admittedSeats } from '@/lib/tickets'
import { useAdminData } from '@/components/admin/useAdminData'
import { extractAdminTicketCode } from '@/lib/admin-ticket-code'
import { createScanBeep } from '@/lib/scan-beep'
import { byName, currentPerformance, databaseTime, guestCounts, initials, matchesGuest, performanceColor, seatList } from '@/lib/admin-guests'

type Filter = 'open' | 'in' | 'all'
type Sheet =
  | { kind: 'camera' }
  | { kind: 'loading' }
  | { kind: 'guest'; id: string; scanned: boolean; found?: BookingWithSeats }
  | { kind: 'problem'; message: string; scanned: boolean }
type Toast = { message: string; undo?: { booking: BookingWithSeats; seats: number[] }; error?: boolean }

const clock = (value: string | null) => value
  ? databaseTime(value).toLocaleTimeString('de-DE', { hour: '2-digit', minute: '2-digit' })
  : ''

export default function AdmissionPage() {
  const { plays, bookings, updatedAt, error, loading, setCheckedIn } = useAdminData(10_000)
  const [playId, setPlayId] = useState('')
  const [query, setQuery] = useState('')
  const [filter, setFilter] = useState<Filter>('open')
  const [view, setView] = useState<'list' | 'map'>('list')
  const [sheet, setSheet] = useState<Sheet | null>(null)
  const [busy, setBusy] = useState<string | null>(null)
  const [toast, setToast] = useState<Toast | null>(null)
  const [actionError, setActionError] = useState('')
  const [scanBeep] = useState(createScanBeep)

  useEffect(() => () => scanBeep.dispose(), [scanBeep])

  function openScanner() {
    scanBeep.prepare()
    setActionError('')
    setSheet({ kind: 'camera' })
  }

  // Chosen once: the list must not jump to the next show while someone is working in it.
  if (!playId && plays.length) setPlayId(currentPerformance(plays)!.id)

  useEffect(() => {
    if (!toast) return
    const timer = window.setTimeout(() => setToast(null), 7000)
    return () => window.clearTimeout(timer)
  }, [toast])

  const play = plays.find(item => item.id === playId)
  const guests = bookings.filter(booking => booking.play_id === playId)
  const counts = guestCounts(guests)
  const searching = query.trim().length > 0
  const code = extractAdminTicketCode(query)

  const matches = searching && !code ? bookings.filter(booking => matchesGuest(booking, query)).sort(byName) : []
  const elsewhere = matches.filter(booking => booking.play_id !== playId).slice(0, 8)
  const list = searching
    ? matches.filter(booking => booking.play_id === playId)
    : guests.filter(booking => booking.status !== 'cancelled' &&
        (filter === 'all' || (filter === 'in' ? admittedSeats(booking).length > 0 : booking.status === 'confirmed')))
      // The newest arrivals first replaces a separate history page.
      .sort(filter === 'in' ? (a, b) => (b.checked_in_at || '').localeCompare(a.checked_in_at || '') : byName)

  async function admit(booking: BookingWithSeats, checkedIn: boolean, seats: number[], fromSheet = false) {
    if (busy) return
    setBusy(booking.id)
    setActionError('')
    const result = await setCheckedIn(booking, checkedIn, seats)
    setBusy(null)
    if (!result.ok) {
      if (fromSheet) setActionError(result.error)
      else setToast({ message: result.error, error: true })
      return
    }
    setSheet(current => current?.kind === 'guest' && current.id === booking.id && current.found
      ? { ...current, found: result.booking }
      : current)
    if (!fromSheet) {
      setToast(checkedIn
        ? { message: `${booking.name} ist drin`, undo: { booking: result.booking, seats } }
        : { message: `${booking.name}: Einlass zurückgenommen` })
      if (checkedIn && searching) setQuery('')
    }
  }

  const lookUp = useCallback(async (ticketCode: string, scanned: boolean) => {
    setActionError('')
    setSheet({ kind: 'loading' })
    try {
      const response = await fetch(`/api/admin/tickets?code=${encodeURIComponent(ticketCode)}`, { cache: 'no-store' })
      if (response.status === 401) { window.location.replace('/admin'); return }
      const data = await response.json() as { success?: boolean; booking?: BookingWithSeats; error?: string }
      setSheet(data.success && data.booking
        ? { kind: 'guest', id: data.booking.id, scanned, found: data.booking }
        : { kind: 'problem', message: data.error || 'Ticket nicht gefunden.', scanned })
    } catch {
      setSheet({ kind: 'problem', message: 'Keine Verbindung. Suche den Gast alternativ über den Namen.', scanned })
    }
  }, [])

  const readCode = useCallback((text: string) => {
    scanBeep.play()
    const ticketCode = extractAdminTicketCode(text)
    if (ticketCode) void lookUp(ticketCode, true)
    else setSheet({ kind: 'problem', message: 'Das ist kein Ticket-Code dieses Theaters.', scanned: true })
  }, [lookUp, scanBeep])

  const openGuest = (id: string) => { setActionError(''); setSheet({ kind: 'guest', id, scanned: false }) }
  const undo = toast?.undo
  const listedGuest = sheet?.kind === 'guest' ? bookings.find(booking => booking.id === sheet.id) : undefined
  const scannedGuest = sheet?.kind === 'guest' ? sheet.found : undefined
  // A change of seats after scanning can also arrive with the next list refresh.
  const sheetGuest = scannedGuest && (scannedGuest.version ?? 0) >= (listedGuest?.version ?? 0) ? scannedGuest : listedGuest

  const row = (booking: BookingWithSeats) => {
    const inside = admittedSeats(booking)
    const waiting = booking.seats.filter(seat => !inside.includes(seat))
    return (
      <li key={booking.id} className='admin-guest' data-state={booking.status}
        style={{ '--c': performanceColor(plays, booking.play_id) } as React.CSSProperties}>
        <i className='admin-avatar' aria-hidden='true'>{initials(booking.name)}</i>
        <button type='button' className='admin-guest-main' onClick={() => openGuest(booking.id)}>
          <strong>{booking.name}</strong>
          <span><b>{seatList(booking.seats) || 'keine Plätze'}</b>{inside.length > 0 ? ` · ${inside.length}/${booking.seats.length} da` : booking.seats.length > 0 && ` · ${booking.seats.length} ${booking.seats.length === 1 ? 'Person' : 'Personen'}`}</span>
        </button>
        {booking.status === 'confirmed' && (
          <div className='admin-guest-done'>
            <button type='button' className='admin-button admin-button-go' disabled={busy !== null || !waiting.length}
              aria-label={`${booking.name}, ${waiting.length} einlassen`} onClick={() => void admit(booking, true, waiting)}>
              {busy === booking.id ? '…' : inside.length ? `Rest (${waiting.length})` : waiting.length > 1 ? `Alle ${waiting.length}` : 'Einlassen'}
            </button>
            {booking.seats.length > 1 && <button type='button' className='admin-link' onClick={() => openGuest(booking.id)}>Teilweise</button>}
          </div>
        )}
        {booking.status === 'checked_in' && (
          <div className='admin-guest-done'>
            <span className='admin-pill' data-tone='ok'>✓ {clock(booking.checked_in_at) || 'da'}</span>
            <button type='button' className='admin-link' disabled={busy !== null}
              aria-label={`Einlass von ${booking.name} zurücknehmen`} onClick={() => void admit(booking, false, inside)}>Zurück</button>
          </div>
        )}
        {booking.status === 'cancelled' && <span className='admin-pill' data-tone='bad'>Storniert</span>}
      </li>
    )
  }

  return (
    <div className='admin-page admin-page-narrow admin-admission'>
      <header className='admin-heading'>
        <h1>Einlass</h1>
        <button type='button' className='admin-button admin-button-primary' onClick={openScanner}>
          QR scannen
        </button>
      </header>

      {error && <p role='alert' className='admin-banner' data-tone='bad'>{error}{updatedAt && ` Letzter Stand: ${updatedAt.toLocaleTimeString('de-DE', { hour: '2-digit', minute: '2-digit' })} Uhr.`}</p>}

      <PerformancePicker plays={plays} selected={playId} onSelect={setPlayId} detail={item => {
        const itemCounts = guestCounts(bookings.filter(booking => booking.play_id === item.id))
        return `${itemCounts.arrivedSeats}/${itemCounts.seats} da`
      }} />

      {play && (
        <section className='admin-progress' aria-label='Stand beim Einlass'>
          <p><strong>{counts.arrivedSeats}</strong> von {counts.seats} Gästen da</p>
          <small>{counts.openBookings} Buchungen offen</small>
          <div className='admin-meter' aria-hidden='true'><i style={{ width: `${counts.seats ? counts.arrivedSeats / counts.seats * 100 : 0}%` }} /></div>
        </section>
      )}

      <div className='admin-searchbar'>
        <form role='search' onSubmit={event => { event.preventDefault(); if (code) { setQuery(''); void lookUp(code, false) } }}>
          <input type='search' value={query} onChange={event => setQuery(event.target.value)} aria-label='Gast suchen'
            placeholder='Name suchen …' autoComplete='off' autoCorrect='off' autoCapitalize='none' spellCheck={false} enterKeyHint='search' />
          {code && <button type='submit' className='admin-button admin-button-primary'>Ticket öffnen</button>}
        </form>
        {!searching && (
          <div className='admin-toolbar'>
            <div className='admin-segments' role='group' aria-label='Liste filtern'>
              {([['open', 'Offen', counts.openBookings], ['in', 'Da', counts.arrivedBookings], ['all', 'Alle', counts.bookings]] as const).map(([value, label, count]) => (
                <button key={value} type='button' aria-pressed={view === 'list' && filter === value}
                  onClick={() => { setFilter(value); setView('list') }}>{label} <span>{count}</span></button>
              ))}
            </div>
            <button type='button' className='admin-button' aria-pressed={view === 'map'} onClick={() => setView(view === 'map' ? 'list' : 'map')}>Saalplan</button>
          </div>
        )}
      </div>

      {loading ? <p className='admin-empty'>Lade Gästeliste …</p>
        : !searching && view === 'map' && play ? <SeatMap capacity={play.total_seats} bookings={guests} color={performanceColor(plays, play.id)} onSelect={openGuest} />
        : list.length ? <ul className='admin-guests'>{list.map(row)}</ul>
        : !code && <p className='admin-empty'>
            {searching ? 'Niemand mit diesem Namen in dieser Vorstellung.'
              : filter === 'open' && counts.bookings ? 'Alle sind da.'
              : filter === 'in' ? 'Noch niemand eingelassen.'
              : 'Keine Buchungen für diese Vorstellung.'}
          </p>}

      {elsewhere.length > 0 && (
        <section className='admin-elsewhere'>
          <h2>In einer anderen Vorstellung gebucht</h2>
          <ul className='admin-guests'>
            {elsewhere.map(booking => (
              <li key={booking.id} className='admin-guest' style={{ '--c': performanceColor(plays, booking.play_id) } as React.CSSProperties}>
                <i className='admin-avatar' aria-hidden='true'>{initials(booking.name)}</i>
                <div className='admin-guest-main'>
                  <strong>{booking.name}</strong>
                  <span>{booking.play?.display_date} · {seatList(booking.seats) || 'storniert'}</span>
                </div>
                <button type='button' className='admin-button' onClick={() => setPlayId(booking.play_id)}>Dorthin</button>
              </li>
            ))}
          </ul>
        </section>
      )}

      {toast && (
        <div className='admin-toast' role='status' data-tone={toast.error ? 'bad' : 'ok'}>
          <div>
            <span>{toast.message}</span>
            {undo && (
              <button type='button' className='admin-toast-plan' onClick={() => { openGuest(undo.booking.id); setToast(null) }}>
                {seatList(undo.seats)} · Saalplan
              </button>
            )}
          </div>
          {undo && <button type='button' onClick={() => void admit(undo.booking, false, undo.seats)}>Rückgängig</button>}
        </div>
      )}

      {sheet && (
        <AdminSheet key={sheet.kind === 'camera' ? 'camera' : 'ticket'} title={sheet.kind === 'camera' ? 'QR-Code scannen' : 'Ticket'} onClose={() => setSheet(null)}>
          {sheet.kind === 'camera' && <TicketScanner onRead={readCode} />}
          {sheet.kind === 'loading' && <p className='admin-empty'>Prüfe Ticket …</p>}
          {sheet.kind === 'problem' && <div className='admin-verdict' data-tone='bad'><strong>Nicht gültig</strong><span>{sheet.message}</span></div>}
          {sheet.kind === 'guest' && sheetGuest && (
            <AdmissionTicket key={sheetGuest.id} booking={sheetGuest}
              capacity={sheetGuest.play?.total_seats ?? plays.find(item => item.id === sheetGuest.play_id)?.total_seats}
              wrongShow={sheetGuest.play_id !== playId} busy={busy !== null} error={actionError}
              onSave={(entering, seats) => void admit(sheetGuest, entering, seats, true)} />
          )}
          {sheet.kind !== 'camera' && sheet.kind !== 'loading' && sheet.scanned && (
            <button type='button' className='admin-button admin-button-primary admin-button-block'
              onClick={openScanner}>Nächstes Ticket scannen</button>
          )}
        </AdminSheet>
      )}
    </div>
  )
}
