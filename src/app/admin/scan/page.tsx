'use client'

import { useCallback, useEffect, useState } from 'react'
import type { BookingWithSeats } from '@/types/database'
import AdminSheet from '@/components/admin/AdminSheet'
import PerformancePicker from '@/components/admin/PerformancePicker'
import SeatMap from '@/components/admin/SeatMap'
import TicketScanner from '@/components/admin/TicketScanner'
import { useAdminData } from '@/components/admin/useAdminData'
import { extractAdminTicketCode } from '@/lib/admin-ticket-code'
import { byName, currentPerformance, databaseTime, guestCounts, initials, matchesGuest, performanceColor, seatList } from '@/lib/admin-guests'

type Filter = 'open' | 'in' | 'all'
type Sheet =
  | { kind: 'camera' }
  | { kind: 'loading' }
  | { kind: 'guest'; id: string; scanned: boolean; found?: BookingWithSeats }
  | { kind: 'problem'; message: string; scanned: boolean }
type Toast = { message: string; undoId?: string; error?: boolean }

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

  // Chosen once: the list must not jump to the next show while someone is working in it.
  useEffect(() => {
    if (!playId && plays.length) setPlayId(currentPerformance(plays)!.id)
  }, [plays, playId])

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
        (filter === 'all' || (filter === 'in') === (booking.status === 'checked_in')))
      // The newest arrivals first replaces a separate history page.
      .sort(filter === 'in' ? (a, b) => (b.checked_in_at || '').localeCompare(a.checked_in_at || '') : byName)

  async function admit(booking: BookingWithSeats, checkedIn: boolean, fromSheet = false) {
    if (busy) return
    setBusy(booking.id)
    setActionError('')
    const result = await setCheckedIn(booking.id, checkedIn)
    setBusy(null)
    if (!result.ok) {
      if (fromSheet) setActionError(result.error)
      else setToast({ message: result.error, error: true })
      return
    }
    setSheet(current => current?.kind === 'guest' && current.found
      ? { ...current, found: { ...current.found, status: checkedIn ? 'checked_in' : 'confirmed', checked_in_at: checkedIn ? new Date().toISOString() : null } }
      : current)
    if (!fromSheet) {
      setToast(checkedIn
        ? { message: `${booking.name} ist drin`, undoId: booking.id }
        : { message: `${booking.name}: Einlass zurückgenommen` })
      if (checkedIn && searching) setQuery('')
    }
  }

  const lookUp = useCallback(async (ticketCode: string, scanned: boolean) => {
    setActionError('')
    setSheet({ kind: 'loading' })
    try {
      const response = await fetch(`/api/admin/tickets?code=${encodeURIComponent(ticketCode)}`, { cache: 'no-store' })
      if (response.status === 401) { window.location.assign('/admin'); return }
      const data = await response.json() as { success?: boolean; booking?: BookingWithSeats; error?: string }
      setSheet(data.success && data.booking
        ? { kind: 'guest', id: data.booking.id, scanned, found: data.booking }
        : { kind: 'problem', message: data.error || 'Ticket nicht gefunden.', scanned })
    } catch {
      setSheet({ kind: 'problem', message: 'Keine Verbindung. Suche den Gast alternativ über den Namen.', scanned })
    }
  }, [])

  const readCode = useCallback((text: string) => {
    const ticketCode = extractAdminTicketCode(text)
    if (ticketCode) void lookUp(ticketCode, true)
    else setSheet({ kind: 'problem', message: 'Das ist kein Ticket-Code dieses Theaters.', scanned: true })
  }, [lookUp])

  const openGuest = (id: string) => { setActionError(''); setSheet({ kind: 'guest', id, scanned: false }) }
  // A scanned ticket is newer than the polled list; list entries are read from the list.
  const sheetGuest = sheet?.kind === 'guest' ? sheet.found || bookings.find(booking => booking.id === sheet.id) : undefined

  const row = (booking: BookingWithSeats) => (
    <li key={booking.id} className='admin-guest' data-state={booking.status}
      style={{ '--c': performanceColor(plays, booking.play_id) } as React.CSSProperties}>
      <i className='admin-avatar' aria-hidden='true'>{initials(booking.name)}</i>
      <button type='button' className='admin-guest-main' onClick={() => openGuest(booking.id)}>
        <strong>{booking.name}</strong>
        <span><b>{seatList(booking.seats) || 'keine Plätze'}</b>{booking.seats.length > 0 && ` · ${booking.seats.length} ${booking.seats.length === 1 ? 'Person' : 'Personen'}`}</span>
      </button>
      {booking.status === 'confirmed' && (
        <button type='button' className='admin-button admin-button-go' disabled={busy !== null}
          aria-label={`${booking.name} einlassen`} onClick={() => void admit(booking, true)}>
          {busy === booking.id ? '…' : 'Einlassen'}
        </button>
      )}
      {booking.status === 'checked_in' && (
        <div className='admin-guest-done'>
          <span className='admin-pill' data-tone='ok'>✓ {clock(booking.checked_in_at) || 'da'}</span>
          <button type='button' className='admin-link' disabled={busy !== null}
            aria-label={`Einlass von ${booking.name} zurücknehmen`} onClick={() => void admit(booking, false)}>Zurück</button>
        </div>
      )}
      {booking.status === 'cancelled' && <span className='admin-pill' data-tone='bad'>Storniert</span>}
    </li>
  )

  return (
    <div className='admin-page admin-page-narrow'>
      <header className='admin-heading'>
        <h1>Einlass</h1>
        <button type='button' className='admin-button admin-button-primary' onClick={() => { setActionError(''); setSheet({ kind: 'camera' }) }}>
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
          <small>{counts.bookings - counts.arrivedBookings} Buchungen offen</small>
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
              {([['open', 'Offen', counts.bookings - counts.arrivedBookings], ['in', 'Da', counts.arrivedBookings], ['all', 'Alle', counts.bookings]] as const).map(([value, label, count]) => (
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
          <span>{toast.message}</span>
          {toast.undoId && <button type='button' onClick={() => {
            const booking = bookings.find(item => item.id === toast.undoId)
            if (booking) void admit(booking, false)
          }}>Rückgängig</button>}
        </div>
      )}

      {sheet && (
        <AdminSheet key={sheet.kind === 'camera' ? 'camera' : 'ticket'} title={sheet.kind === 'camera' ? 'QR-Code scannen' : 'Ticket'} onClose={() => setSheet(null)}>
          {sheet.kind === 'camera' && <TicketScanner onRead={readCode} />}
          {sheet.kind === 'loading' && <p className='admin-empty'>Prüfe Ticket …</p>}
          {sheet.kind === 'problem' && <div className='admin-verdict' data-tone='bad'><strong>Nicht gültig</strong><span>{sheet.message}</span></div>}
          {sheet.kind === 'guest' && sheetGuest && (() => {
            const wrongShow = sheetGuest.play_id !== playId
            const verdict = sheetGuest.status === 'cancelled' ? { tone: 'bad', title: 'Storniert', text: 'Dieses Ticket ist nicht gültig.' }
              : sheetGuest.status === 'checked_in' ? { tone: 'warn', title: 'Schon drin', text: `Eingelassen um ${clock(sheetGuest.checked_in_at)} Uhr.` }
              : wrongShow ? { tone: 'warn', title: 'Andere Vorstellung', text: `Gebucht für ${sheetGuest.play?.display_date}.` }
              : { tone: 'ok', title: 'Gültig', text: 'Noch nicht eingelassen.' }
            return (
              <>
                <div className='admin-verdict' data-tone={verdict.tone} role='status'><strong>{verdict.title}</strong><span>{verdict.text}</span></div>
                <p className='admin-sheet-name'>{sheetGuest.name}</p>
                <p className='admin-sheet-seats'>{seatList(sheetGuest.seats) || '—'}</p>
                <p className='admin-muted'>{sheetGuest.seats.length} {sheetGuest.seats.length === 1 ? 'Person' : 'Personen'} · {sheetGuest.play?.display_date}</p>
                {actionError && <p role='alert' className='admin-error'>{actionError}</p>}
                <div className='admin-sheet-actions'>
                  {sheetGuest.status === 'confirmed' && (
                    <button type='button' className={`admin-button ${wrongShow ? '' : 'admin-button-go'}`} disabled={busy !== null}
                      onClick={() => void admit(sheetGuest, true, true)}>
                      {busy ? 'Speichert …' : wrongShow ? 'Trotzdem einlassen' : 'Einlassen'}
                    </button>
                  )}
                  {sheetGuest.status === 'checked_in' && (
                    <button type='button' className='admin-button' disabled={busy !== null}
                      onClick={() => void admit(sheetGuest, false, true)}>Einlass zurücknehmen</button>
                  )}
                </div>
              </>
            )
          })()}
          {sheet.kind !== 'camera' && sheet.kind !== 'loading' && sheet.scanned && (
            <button type='button' className='admin-button admin-button-primary admin-button-block'
              onClick={() => { setActionError(''); setSheet({ kind: 'camera' }) }}>Nächstes Ticket scannen</button>
          )}
        </AdminSheet>
      )}
    </div>
  )
}
