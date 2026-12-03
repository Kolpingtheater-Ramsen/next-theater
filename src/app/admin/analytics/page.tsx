'use client'

import { useCallback, useEffect, useState } from 'react'
import { useRouter } from 'next/navigation'
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import type { AdminStats } from '@/lib/admin-stats'

const short = (date: string) => new Date(`${date}T12:00:00Z`).toLocaleDateString('de-DE', { day: '2-digit', month: '2-digit', timeZone: 'UTC' })

// "So, 27.12.2026 · 17:00 Uhr" on two short lines, so the table fits a phone.
const compact = (label: string) => label.replace(/(\d\d\.\d\d\.)\d{4}/, '$1').replace(/ Uhr$/, '').split(' · ')

// Days without a reservation still take up space, otherwise the time axis lies.
function withEmptyDays(days: AdminStats['days']) {
  if (!days.length) return []
  const seats = new Map(days.map(day => [day.date, day.seats]))
  const result: AdminStats['days'] = []
  for (let time = Date.parse(`${days[0].date}T12:00:00Z`); time <= Date.parse(`${days.at(-1)!.date}T12:00:00Z`); time += 86_400_000) {
    const date = new Date(time).toISOString().slice(0, 10)
    result.push({ date, seats: seats.get(date) || 0 })
  }
  return result
}

export default function StatisticsPage() {
  const router = useRouter()
  const [stats, setStats] = useState<AdminStats | null>(null)
  const [error, setError] = useState('')

  const load = useCallback(async () => {
    setError('')
    try {
      const response = await fetch('/api/admin/analytics', { cache: 'no-store' })
      if (response.status === 401) { router.replace('/admin'); return }
      const result = await response.json() as { success?: boolean; data?: AdminStats; error?: string }
      if (!result.success || !result.data) throw new Error(result.error)
      setStats(result.data)
    } catch {
      setError('Die Statistik konnte nicht geladen werden.')
    }
  }, [router])

  useEffect(() => { void load() }, [load])

  const days = stats ? withEmptyDays(stats.days) : []

  return (
    <div className='admin-page'>
      <header className='admin-heading'>
        <h1>Statistik</h1>
        <button type='button' className='admin-button' onClick={() => void load()}>Aktualisieren</button>
      </header>

      {error && <p role='alert' className='admin-banner' data-tone='bad'>{error}</p>}
      {!stats && !error && <p className='admin-empty'>Lade Statistik …</p>}

      {stats && (
        <>
          <dl className='admin-stats'>
            <div><dt>Buchungen</dt><dd>{stats.summary.bookings}</dd></div>
            <div><dt>Reservierte Plätze</dt><dd>{stats.summary.seats}</dd></div>
            <div><dt>Gäste da</dt><dd>{stats.summary.arrivedGuests}</dd></div>
            <div><dt>Ø Personen je Buchung</dt><dd>{stats.summary.avgGroupSize.toLocaleString('de-DE', { maximumFractionDigits: 1 })}</dd></div>
            <div><dt>Stornierte Buchungen</dt><dd>{stats.summary.cancellations}</dd></div>
          </dl>

          <section className='admin-card'>
            <h2>Je Vorstellung</h2>
            <div className='admin-table-scroll'>
              <table>
                <thead><tr><th>Termin</th><th>Plätze</th><th>Buchungen</th><th>Da</th><th>Storno</th></tr></thead>
                <tbody>
                  {stats.plays.map(play => (
                    <tr key={play.play_id}>
                      <th scope='row'>{compact(play.display_date).map(part => <span key={part}>{part}</span>)}</th>
                      <td>
                        {play.seats}/{play.total_seats}
                        <div className='admin-meter' aria-hidden='true'><i style={{ width: `${Math.min(100, play.seats / play.total_seats * 100)}%` }} /></div>
                      </td>
                      <td>{play.bookings}</td>
                      <td>{play.arrived_guests}</td>
                      <td>{play.cancellations}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>

          {days.length > 0 && (
            <section className='admin-card'>
              <h2>Reservierte Plätze je Buchungstag</h2>
              <div className='admin-chart'>
                <ResponsiveContainer width='100%' height='100%'>
                  <BarChart data={days} margin={{ top: 8, right: 4, bottom: 0, left: -20 }}>
                    <CartesianGrid vertical={false} stroke='var(--color-site-700)' />
                    <XAxis dataKey='date' tickFormatter={short} stroke='var(--admin-muted)' fontSize={12} tickLine={false} />
                    <YAxis allowDecimals={false} stroke='var(--admin-muted)' fontSize={12} tickLine={false} axisLine={false} />
                    <Tooltip cursor={{ fill: 'var(--color-site-700)', opacity: 0.4 }} labelFormatter={value => short(String(value))}
                      contentStyle={{ background: 'var(--color-site-900)', border: '1px solid var(--color-site-700)', borderRadius: 8 }}
                      itemStyle={{ color: 'var(--color-site-50)' }} />
                    <Bar dataKey='seats' name='Plätze' fill='var(--admin-chart)' radius={[4, 4, 0, 0]} maxBarSize={36} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
              <details>
                <summary>Als Tabelle</summary>
                <div className='admin-table-scroll'>
                  <table>
                    <thead><tr><th>Tag</th><th>Plätze</th></tr></thead>
                    <tbody>{stats.days.map(day => <tr key={day.date}><th scope='row'>{short(day.date)}</th><td>{day.seats}</td></tr>)}</tbody>
                  </table>
                </div>
              </details>
              <p className='admin-muted'>Gezählt wird, was heute noch reserviert ist, nach dem Tag der Buchung.</p>
            </section>
          )}
        </>
      )}
    </div>
  )
}
