'use client'

import { useState } from 'react'
import type { BookingWithSeats } from '@/types/database'
import AdminSheet from '@/components/admin/AdminSheet'
import PerformancePicker from '@/components/admin/PerformancePicker'
import SeatMap from '@/components/admin/SeatMap'
import { useAdminData } from '@/components/admin/useAdminData'
import { byName, databaseTime, guestCounts, initials, matchesGuest, performanceColor, seatList } from '@/lib/admin-guests'
import { admittedSeats, hasStarted } from '@/lib/tickets'

type Confirm = 'cancel' | 'delete' | null

const statusPill = {
  confirmed: { label: 'Reserviert', tone: 'info' },
  checked_in: { label: 'Da', tone: 'ok' },
  cancelled: { label: 'Storniert', tone: 'bad' },
} as const

function bookingStatus(booking: BookingWithSeats) {
  const count = admittedSeats(booking).length
  return count && booking.status === 'confirmed' ? `${count}/${booking.seats.length} da` : statusPill[booking.status].label
}

export default function BookingsPage() {
  const { plays, bookings, updatedAt, error, loading, reload } = useAdminData(60_000)
  const [playId, setPlayId] = useState('all')
  const [query, setQuery] = useState('')
  const [cancelled, setCancelled] = useState(false)
  const [order, setOrder] = useState<'newest' | 'name'>('newest')
  const [showMap, setShowMap] = useState(false)
  const [openId, setOpenId] = useState<string | null>(null)
  const [confirm, setConfirm] = useState<Confirm>(null)
  const [busy, setBusy] = useState(false)
  const [notice, setNotice] = useState<{ text: string; error?: boolean } | null>(null)

  const play = plays.find(item => item.id === playId)
  const selected = playId === 'all' ? bookings : bookings.filter(booking => booking.play_id === playId)
  const counts = guestCounts(selected)
  const cancelledCount = selected.filter(booking => booking.status === 'cancelled').length
  const list = selected
    .filter(booking => (booking.status === 'cancelled') === cancelled && (!query.trim() || matchesGuest(booking, query)))
    .sort(order === 'name' ? byName : (a, b) => b.created_at.localeCompare(a.created_at))
  const open = bookings.find(booking => booking.id === openId)

  const show = (id: string | null) => { setOpenId(id); setConfirm(null); setNotice(null) }

  async function run(url: string, init: RequestInit, success: string, after?: () => void, failure?: string) {
    setBusy(true)
    setNotice(null)
    try {
      const response = await fetch(url, init)
      if (response.status === 401) { window.location.replace('/admin'); return }
      const data = await response.json() as { success?: boolean; error?: string }
      if (!data.success) {
        setNotice({ text: failure || data.error || 'Das hat nicht geklappt.', error: true })
      } else {
        setNotice({ text: success })
        after?.()
      }
      setConfirm(null)
      await reload()
    } catch {
      setNotice({ text: 'Keine Verbindung. Bitte erneut versuchen.', error: true })
    } finally { setBusy(false) }
  }

  const sendMail = (booking: BookingWithSeats) =>
    run(`/api/bookings/${booking.id}/email`, { method: 'POST' }, `Ticketmail an ${booking.email} verschickt.`, undefined,
      'Die Mail ging nicht raus. Höchstens drei Versuche je Stunde sind möglich.')

  const cancel = (booking: BookingWithSeats) => run(`/api/bookings/${booking.id}`,
    { method: 'DELETE', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ version: booking.version || 0 }) },
    'Storniert. Die Plätze sind wieder frei.')

  const remove = (booking: BookingWithSeats) =>
    run(`/api/admin/bookings/${booking.id}`, { method: 'DELETE' },
      `Buchung von ${booking.name} gelöscht.`, () => setOpenId(null))

  async function exportCsv() {
    const params = new URLSearchParams({ format: 'csv' })
    if (play) params.set('playId', play.id)
    try {
      const response = await fetch(`/api/admin/bookings?${params}`, { cache: 'no-store' })
      if (!response.ok) throw new Error('export')
      const url = URL.createObjectURL(await response.blob())
      const link = document.createElement('a')
      link.href = url
      link.download = `buchungen-${play ? `${play.date}-${play.time.replace(':', '')}` : 'alle'}.csv`
      link.click()
      URL.revokeObjectURL(url)
    } catch {
      setNotice({ text: 'Der CSV-Export ist fehlgeschlagen.', error: true })
    }
  }

  return (
    <div className='admin-page'>
      <header className='admin-heading'>
        <h1>Buchungen</h1>
        <a href='/booking/vorab' className='admin-button admin-button-primary'>Für Gäste reservieren</a>
      </header>

      {error && <p role='alert' className='admin-banner' data-tone='bad'>{error}</p>}
      {notice && !open && <p role={notice.error ? 'alert' : 'status'} className='admin-banner' data-tone={notice.error ? 'bad' : 'ok'}>{notice.text}</p>}

      <PerformancePicker plays={plays} selected={playId} onSelect={setPlayId}
        allDetail={`${guestCounts(bookings).seats} Plätze`}
        detail={item => `${guestCounts(bookings.filter(booking => booking.play_id === item.id)).seats}/${item.total_seats} belegt`} />

      <p className='admin-summary'>
        <span><strong>{counts.bookings}</strong> Buchungen</span>
        <span><strong>{counts.seats}</strong> Plätze</span>
        {play && <span><strong>{Math.max(0, play.total_seats - counts.seats)}</strong> frei</span>}
      </p>

      <div className='admin-searchbar'>
        <input type='search' value={query} onChange={event => setQuery(event.target.value)} aria-label='Buchung suchen'
          placeholder='Name, E-Mail oder Platz' autoComplete='off' spellCheck={false} />
        <div className='admin-toolbar'>
          <div className='admin-segments' role='group' aria-label='Status'>
            <button type='button' aria-pressed={!cancelled} onClick={() => setCancelled(false)}>Aktiv <span>{counts.bookings}</span></button>
            <button type='button' aria-pressed={cancelled} onClick={() => { setCancelled(true); setShowMap(false) }}>Storniert <span>{cancelledCount}</span></button>
          </div>
          <button type='button' className='admin-button' onClick={() => setOrder(order === 'newest' ? 'name' : 'newest')}>
            {order === 'newest' ? 'Neueste zuerst' : 'Nach Name'}
          </button>
          {play && !cancelled && (
            <button type='button' className='admin-button' aria-pressed={showMap} onClick={() => setShowMap(!showMap)}>Saalplan</button>
          )}
          <button type='button' className='admin-button' onClick={() => void exportCsv()} disabled={!updatedAt}
            title='Alle aktiven Buchungen der gewählten Vorstellung'>CSV</button>
        </div>
      </div>

      {loading ? <p className='admin-empty'>Lade Buchungen …</p>
        : showMap && play ? <SeatMap capacity={play.total_seats} bookings={selected} color={performanceColor(plays, play.id)} onSelect={show} />
        : list.length === 0 ? <p className='admin-empty'>{query.trim() ? 'Nichts gefunden.' : cancelled ? 'Keine Stornierungen.' : 'Noch keine Buchungen.'}</p>
        : (
          <ul className='admin-bookings'>
            {list.map(booking => (
              <li key={booking.id} style={{ '--c': performanceColor(plays, booking.play_id) } as React.CSSProperties}>
                <button type='button' onClick={() => show(booking.id)}>
                  <i className='admin-avatar' aria-hidden='true'>{initials(booking.name)}</i>
                  <span className='admin-booking-who'><strong>{booking.name}</strong><small>{booking.email}</small></span>
                  <span className='admin-booking-what'><b>{seatList(booking.seats) || '—'}</b><small>{booking.play?.display_date}</small></span>
                  <span className='admin-booking-state'>
                    <span className='admin-pill' data-tone={statusPill[booking.status].tone}>{bookingStatus(booking)}</span>
                    {booking.email_status === 'failed' && <span className='admin-pill' data-tone='bad'>Mail fehlt</span>}
                  </span>
                </button>
              </li>
            ))}
          </ul>
        )}

      {open && (() => {
        const openPlay = plays.find(item => item.id === open.play_id)
        const started = openPlay ? hasStarted(openPlay) : false
        return (
          <AdminSheet title={open.name} onClose={() => show(null)}>
            <dl className='admin-details'>
              <div><dt>E-Mail</dt><dd><a href={`mailto:${open.email}`}>{open.email}</a></dd></div>
              <div><dt>Vorstellung</dt><dd>{open.play?.display_date}</dd></div>
              <div><dt>Plätze</dt><dd>{seatList(open.seats) || 'wieder freigegeben'}</dd></div>
              <div><dt>Status</dt><dd>{bookingStatus(open)}</dd></div>
              {open.email_status === 'failed' && <div><dt>Ticketmail</dt><dd>Versand fehlgeschlagen</dd></div>}
              <div><dt>Gebucht am</dt><dd>{databaseTime(open.created_at).toLocaleString('de-DE', { dateStyle: 'medium', timeStyle: 'short' })}</dd></div>
            </dl>

            {notice && <p role={notice.error ? 'alert' : 'status'} className='admin-banner' data-tone={notice.error ? 'bad' : 'ok'}>{notice.text}</p>}

            {confirm === null && (
              <div className='admin-sheet-actions'>
                <a className='admin-button' href={`/booking/view/${open.id}`} target='_blank' rel='noopener noreferrer'>Ticket ansehen</a>
                {open.status === 'confirmed' && (
                  <button type='button' className='admin-button' disabled={busy} onClick={() => void sendMail(open)}>Ticketmail erneut senden</button>
                )}
                {open.status === 'confirmed' && !open.checked_in_at && !started && (
                  <button type='button' className='admin-button admin-button-danger' onClick={() => setConfirm('cancel')}>Stornieren</button>
                )}
                {open.status === 'cancelled' && (
                  <button type='button' className='admin-button admin-button-danger' onClick={() => setConfirm('delete')}>Endgültig löschen</button>
                )}
              </div>
            )}
            {admittedSeats(open).length > 0 && <p className='admin-muted'>Zum Stornieren zuerst im Einlass zurücknehmen.</p>}

            {confirm && (
              <div className='admin-confirm'>
                <p>{confirm === 'cancel'
                  ? `Buchung von ${open.name} stornieren? Die Plätze werden frei und ${open.email} bekommt eine Stornierungsmail.`
                  : `Buchung von ${open.name} endgültig löschen? Sie verschwindet auch aus der Statistik. Das lässt sich nicht rückgängig machen.`}</p>
                <div className='admin-sheet-actions'>
                  <button type='button' className='admin-button' disabled={busy} onClick={() => setConfirm(null)}>Abbrechen</button>
                  <button type='button' className='admin-button admin-button-danger' disabled={busy}
                    onClick={() => void (confirm === 'cancel' ? cancel(open) : remove(open))}>
                    {busy ? 'Moment …' : confirm === 'cancel' ? 'Ja, stornieren' : 'Ja, löschen'}
                  </button>
                </div>
              </div>
            )}
          </AdminSheet>
        )
      })()}
    </div>
  )
}
