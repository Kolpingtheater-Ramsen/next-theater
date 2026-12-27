'use client'

import { useState } from 'react'
import AdminSheet from '@/components/admin/AdminSheet'
import { useAdminData, type AdminPlay } from '@/components/admin/useAdminData'
import { guestCounts, performanceColor } from '@/lib/admin-guests'
import { MAX_CAPACITY } from '@/lib/tickets'

type Form = { id: string | null; title: string; date: string; time: string; total_seats: string }
const empty: Form = { id: null, title: '', date: '', time: '', total_seats: '78' }

function displayDate(date: string, time: string) {
  const day = new Date(`${date}T12:00:00Z`)
  const weekday = ['So', 'Mo', 'Di', 'Mi', 'Do', 'Fr', 'Sa'][day.getUTCDay()]
  const [year, month, dayOfMonth] = date.split('-')
  return `${weekday}, ${dayOfMonth}.${month}.${year} · ${time} Uhr`
}

export default function PerformancesPage() {
  const { plays, bookings, error, loading, reload } = useAdminData()
  const [form, setForm] = useState<Form | null>(null)
  const [removing, setRemoving] = useState<AdminPlay | null>(null)
  const [busy, setBusy] = useState(false)
  const [failure, setFailure] = useState('')

  async function send(method: 'POST' | 'PUT' | 'DELETE', body: object) {
    setBusy(true)
    setFailure('')
    try {
      const response = await fetch('/api/admin/plays', { method, headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) })
      if (response.status === 401) { window.location.replace('/admin'); return }
      const data = await response.json() as { success?: boolean; error?: string }
      if (!data.success) { setFailure(data.error || 'Das hat nicht geklappt.'); return }
      setForm(null)
      setRemoving(null)
      await reload()
    } catch {
      setFailure('Keine Verbindung. Bitte erneut versuchen.')
    } finally { setBusy(false) }
  }

  function save(event: React.FormEvent) {
    event.preventDefault()
    if (!form) return
    const { id, title, date, time } = form
    void send(id ? 'PUT' : 'POST', {
      ...(id && { id }), title: title.trim(), date, time,
      total_seats: Number(form.total_seats), display_date: displayDate(date, time),
    })
  }

  const field = (key: 'title' | 'date' | 'time' | 'total_seats', label: string, props: React.InputHTMLAttributes<HTMLInputElement>) => (
    <label>{label}
      <input {...props} required value={form![key]} onChange={event => setForm({ ...form!, [key]: event.target.value })} />
    </label>
  )

  return (
    <div className='admin-page admin-page-narrow'>
      <header className='admin-heading'>
        <h1>Termine</h1>
        <button type='button' className='admin-button admin-button-primary' onClick={() => { setFailure(''); setForm(empty) }}>Neue Vorstellung</button>
      </header>

      {error && <p role='alert' className='admin-banner' data-tone='bad'>{error}</p>}
      {loading && <p className='admin-empty'>Lade Termine …</p>}
      {!loading && plays.length === 0 && <p className='admin-empty'>Noch keine Vorstellung angelegt.</p>}

      <ul className='admin-plays'>
        {plays.map(play => {
          const seats = guestCounts(bookings.filter(booking => booking.play_id === play.id)).seats
          return (
            <li key={play.id} style={{ '--c': performanceColor(plays, play.id) } as React.CSSProperties}>
              <div>
                <strong>{play.display_date}</strong>
                <span>{play.title}</span>
                <small>{seats} von {play.total_seats} Plätzen belegt</small>
                <div className='admin-meter' aria-hidden='true'><i style={{ width: `${Math.min(100, seats / play.total_seats * 100)}%` }} /></div>
              </div>
              {play.booking_count === 0 ? (
                <div className='admin-play-actions'>
                  <button type='button' className='admin-button' onClick={() => {
                    setFailure('')
                    setForm({ id: play.id, title: play.title, date: play.date, time: play.time, total_seats: String(play.total_seats) })
                  }}>Bearbeiten</button>
                  <button type='button' className='admin-button admin-button-danger' onClick={() => { setFailure(''); setRemoving(play) }}>Löschen</button>
                </div>
              ) : <p className='admin-muted'>Gebucht, daher nicht änderbar</p>}
            </li>
          )
        })}
      </ul>

      <p className='admin-muted admin-footnote'>
        Buchungsdaten werden 14 Tage nach der jeweiligen Vorstellung automatisch gelöscht. Heruntergeladene CSV-Dateien bitte selbst löschen.
      </p>

      {form && (
        <AdminSheet title={form.id ? 'Vorstellung bearbeiten' : 'Neue Vorstellung'} onClose={() => setForm(null)}>
          <form className='admin-form' onSubmit={save}>
            {field('title', 'Titel', { type: 'text', maxLength: 120 })}
            {field('date', 'Datum', { type: 'date' })}
            {field('time', 'Uhrzeit', { type: 'time' })}
            {field('total_seats', 'Plätze', { type: 'number', min: 1, max: MAX_CAPACITY, inputMode: 'numeric' })}
            {failure && <p role='alert' className='admin-error'>{failure}</p>}
            <button type='submit' className='admin-button admin-button-primary admin-button-block' disabled={busy}>{busy ? 'Speichert …' : 'Speichern'}</button>
          </form>
        </AdminSheet>
      )}

      {removing && (
        <AdminSheet title='Vorstellung löschen' onClose={() => setRemoving(null)}>
          <p>{removing.display_date} wirklich löschen?</p>
          {failure && <p role='alert' className='admin-error'>{failure}</p>}
          <div className='admin-sheet-actions'>
            <button type='button' className='admin-button' onClick={() => setRemoving(null)} disabled={busy}>Abbrechen</button>
            <button type='button' className='admin-button admin-button-danger' disabled={busy} onClick={() => void send('DELETE', { id: removing.id })}>Ja, löschen</button>
          </div>
        </AdminSheet>
      )}
    </div>
  )
}
