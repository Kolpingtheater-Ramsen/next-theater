'use client'

import { useInitialRequest } from '@/lib/use-initial-request'
import { useCallback, useState } from 'react'
import { useRouter } from 'next/navigation'
import {
  Bar, BarChart, CartesianGrid, LabelList, Line, LineChart, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis,
} from 'recharts'
import ChartCard, { DataTable } from '@/components/admin/ChartCard'
import PerformancePicker from '@/components/admin/PerformancePicker'
import { performanceColor, shortPerformance } from '@/lib/admin-guests'
import { summarize, WEEKDAYS, type StatsData } from '@/lib/admin-stats'
import { BLOCKED_SEATS, SEATS_PER_ROW, seatLabel } from '@/lib/tickets'

const number = (value: number, digits = 0) => value.toLocaleString('de-DE', { maximumFractionDigits: digits })
const percent = (value: number) => `${number(value * 100)} %`
const shortDay = (date: string) => new Date(`${date}T12:00:00Z`).toLocaleDateString('de-DE', { day: '2-digit', month: '2-digit', timeZone: 'UTC' })

const axis = { stroke: 'var(--admin-line)', tick: { fill: 'var(--admin-muted)', fontSize: 11 }, tickLine: false } as const
const grid = <CartesianGrid vertical={false} stroke='var(--admin-line)' />
const tooltip = {
  cursor: { fill: 'var(--admin-line)', opacity: 0.35 },
  contentStyle: { background: 'var(--color-site-900)', border: '1px solid var(--admin-line)', borderRadius: 10, fontSize: 13 },
  itemStyle: { color: 'var(--color-site-50)', padding: 0 },
  labelStyle: { color: 'var(--admin-muted)' },
} as const

function Chart({ children, tall }: { children: React.ReactElement; tall?: boolean }) {
  return <div className='admin-chart' data-tall={tall || undefined}><ResponsiveContainer width='100%' height='100%'>{children}</ResponsiveContainer></div>
}

// One series of counts. It wears the colour of the performance being looked at.
function Counts({ data, x, y = 'bookings', name = 'Buchungen', color, interval }: {
  data: object[]; x: string; y?: string; name?: string; color: string; interval?: number
}) {
  return (
    <Chart>
      <BarChart data={data} margin={{ top: 8, right: 4, bottom: 0, left: -26 }}>
        {grid}
        <XAxis dataKey={x} interval={interval ?? 'preserveStartEnd'} {...axis} />
        <YAxis allowDecimals={false} {...axis} axisLine={false} />
        <Tooltip {...tooltip} />
        <Bar dataKey={y} name={name} fill={color} radius={[4, 4, 0, 0]} maxBarSize={40} />
      </BarChart>
    </Chart>
  )
}

function Tile({ label, value, note, hue, share }: { label: string; value: string; note: string; hue: string; share?: number }) {
  return (
    <div className='admin-tile' style={{ '--c': hue } as React.CSSProperties}>
      <dt>{label}</dt>
      <dd>{value}</dd>
      <small>{note}</small>
      {share !== undefined && <div className='admin-meter' aria-hidden='true'><i style={{ width: `${Math.min(100, share * 100)}%` }} /></div>}
    </div>
  )
}

export default function StatisticsPage() {
  const router = useRouter()
  const [data, setData] = useState<StatsData | null>(null)
  const [updatedAt, setUpdatedAt] = useState<Date | null>(null)
  const [playId, setPlayId] = useState('all')
  const [error, setError] = useState('')

  const load = useCallback(async (signal?: AbortSignal) => {
    try {
      const response = await fetch('/api/admin/analytics', { cache: 'no-store', signal })
      if (response.status === 401) { router.replace('/admin'); return }
      const result = await response.json() as { success?: boolean; data?: StatsData }
      if (!result.success || !result.data) throw new Error('load')
      if (signal?.aborted) return
      setError('')
      setData(result.data)
      setUpdatedAt(new Date())
    } catch {
      if (!signal?.aborted) setError('Die Statistik konnte nicht geladen werden.')
    }
  }, [router])

  useInitialRequest(load)

  if (!data) {
    return (
      <div className='admin-page'>
        <header className='admin-heading'><h1>Statistik</h1></header>
        {error ? <p role='alert' className='admin-banner' data-tone='bad'>{error}</p> : <p className='admin-empty'>Lade Statistik …</p>}
      </div>
    )
  }

  const overall = summarize(data)
  const stats = playId === 'all' ? overall : summarize(data, playId)
  const { totals } = stats
  const scope = data.plays.filter(play => playId === 'all' || play.id === playId)
  const color = (id: string) => performanceColor(data.plays, id)
  const short = (id: string) => shortPerformance(data.plays.find(play => play.id === id)!)
  const accent = playId === 'all' ? 'var(--perf-5)' : color(playId)
  const cancelledPlaces = totals.unknownSizes ? 'Platzzahl unvollständig'
    : `${totals.cancelledSeats} ${totals.cancelledSeats === 1 ? 'Platz' : 'Plätze'}`

  const timeline = stats.days.map(day => ({
    date: shortDay(day.date),
    released: -day.released,
    ...Object.fromEntries(scope.flatMap((play, index) => [[`new-${play.id}`, day.added[index]], [`sum-${play.id}`, day.cumulative[index]]])),
  }))
  const capacity = Math.max(0, ...scope.map(play => play.total_seats))
  const legend = (showReleases = false) => (
    <ul className='admin-keys'>
      {scope.map(play => <li key={play.id}><i style={{ background: color(play.id) }} />{short(play.id)}</li>)}
      {showReleases && <li><i style={{ background: 'var(--admin-bad)' }} />Freigegeben</li>}
    </ul>
  )

  const heatMax = Math.max(1, ...stats.heat.flat())
  const arrivalData = stats.arrivals.bins.map((bin, index) => ({
    label: index === 0 ? `< ${bin.from + 5}` : index === stats.arrivals.bins.length - 1 ? `≥ ${bin.from}` : String(bin.from),
    guests: bin.guests,
  }))
  const median = stats.arrivals.median

  return (
    <div className='admin-page'>
      <header className='admin-heading'>
        <h1>Statistik</h1>
        <div className='admin-heading-actions'>
          {updatedAt && <span className='admin-muted'>Stand {updatedAt.toLocaleTimeString('de-DE', { hour: '2-digit', minute: '2-digit' })} Uhr</span>}
          <button type='button' className='admin-button' onClick={() => void load()}>Aktualisieren</button>
        </div>
      </header>
      {error && <p role='alert' className='admin-banner' data-tone='bad'>{error}</p>}

      <PerformancePicker plays={data.plays} selected={playId} onSelect={setPlayId}
        allDetail={`${overall.totals.seats} Plätze`}
        detail={play => `${overall.perPlay.find(item => item.id === play.id)!.seats}/${play.total_seats} belegt`} />

      <dl className='admin-tiles'>
        <Tile hue='var(--perf-4)' label='Reservierte Plätze' value={number(totals.seats)} note={`von ${totals.capacity} · ${percent(totals.occupancy)} ausgelastet`} share={totals.occupancy} />
        <Tile hue='var(--perf-3)' label='Noch frei' value={number(totals.free)} note={`bei ${scope.length} ${scope.length === 1 ? 'Vorstellung' : 'Vorstellungen'}`} />
        <Tile hue='var(--perf-1)' label='Aktive Buchungen' value={number(totals.bookings)} note={`${totals.bookings + totals.cancellations} insgesamt · ${totals.newBookings} neu in 24 h`} />
        <Tile hue='var(--perf-2)' label='Ø Gruppengröße' value={number(totals.avgGroup, 1)} note={`Median ${number(totals.medianGroup, 1)} Personen`} />
        <Tile hue='var(--perf-5)' label='Verschiedene Gäste' value={number(totals.guests)} note={`${totals.repeatGuests} mit mehreren Buchungen`} />
        <Tile hue='var(--perf-6)' label='Gäste da' value={number(totals.arrivedSeats)} note={`${percent(totals.arrivalRate)} der reservierten Plätze`} share={totals.arrivalRate} />
        <Tile hue='var(--perf-8)' label='Stornierungen' value={number(totals.cancellations)}
          note={`${percent(totals.cancellationRate)} aller Buchungen · ${cancelledPlaces}`} />
        <Tile hue='var(--perf-7)' label='Wallet-Tickets' value={number(totals.wallet)} note={`${percent(totals.walletRate)} der Buchungen`} share={totals.walletRate} />
        <Tile hue='var(--perf-4)' label='Ticketmails verschickt' value={number(totals.mailSent)} note={totals.mailFailed ? `${totals.mailFailed} fehlgeschlagen – siehe Buchungen` : 'keine fehlgeschlagen'} />
      </dl>

      <ChartCard title='Füllstand je Vorstellung'>
        <ul className='admin-fill'>
          {stats.perPlay.map(play => (
            <li key={play.id} style={{ '--c': color(play.id) } as React.CSSProperties}>
              <p>
                <strong>{short(play.id)}</strong>
                {play.firstFull && !play.unknownSizes && <span className='admin-muted'>Erstmals voll am {shortDay(play.firstFull)}</span>}
                <span>{play.seats}/{play.total} · {percent(play.occupancy)}</span>
              </p>
              <div className='admin-stack' role='img' aria-label={`${play.arrived} da, ${play.expected} reserviert, ${play.free} frei`}>
                {play.arrived > 0 && <i data-part='arrived' style={{ flexGrow: play.arrived }} />}
                {play.expected > 0 && <i data-part='expected' style={{ flexGrow: play.expected }} />}
                {play.free > 0 && <i data-part='free' style={{ flexGrow: play.free }} />}
              </div>
            </li>
          ))}
        </ul>
        <ul className='admin-keys'>
          <li><i style={{ background: 'var(--admin-go)' }} />da</li>
          <li><i style={{ background: 'linear-gradient(90deg, var(--perf-1), var(--perf-2), var(--perf-3), var(--perf-4))' }} />reserviert (Farbe der Vorstellung)</li>
          <li><i style={{ background: 'var(--admin-line)' }} />frei</li>
        </ul>
        <DataTable head={['Termin', 'Plätze', 'Frei', 'Quote', 'Aktive Buchungen', 'Ø Gruppe', 'Neu 24 h', 'Da', 'Stornos', 'Stornierte Plätze']}
          rows={stats.perPlay.map(play => [short(play.id), play.seats, play.free, percent(play.occupancy), play.bookings, number(play.avgGroup, 1), play.newSeats, play.arrived, play.cancellations, play.unknownSizes ? 'unvollständig' : play.cancelledSeats])} />
      </ChartCard>

      {timeline.length === 0 ? <p className='admin-empty'>Verläufe erscheinen mit der ersten Buchung.</p> : (
        <>
          {totals.unknownSizes > 0 && (
            <p className='admin-banner' role='note'>
              {totals.unknownSizes === 1 ? 'Bei einem älteren Storno fehlt die Platzzahl.' : `Bei ${totals.unknownSizes} älteren Stornos fehlt die Platzzahl.`}
              {' '}Diese Buchungen zählen bei den Buchungszeiten mit. Im Platzverlauf und bei den Gruppengrößen fehlen sie.
            </p>
          )}
          <ChartCard title='Wie schnell füllt sich der Saal?' hint='Belegte Plätze am Tagesende. Freigegebene Plätze zählen bis zur Stornierung oder Änderung mit.'
            table={{ head: ['Tag', ...scope.map(play => short(play.id))], rows: stats.days.map(day => [shortDay(day.date), ...day.cumulative]) }}>
            <Chart tall>
              <LineChart data={timeline} margin={{ top: 12, right: 8, bottom: 0, left: -26 }}>
                {grid}
                <XAxis dataKey='date' interval='preserveStartEnd' minTickGap={16} {...axis} />
                <YAxis allowDecimals={false} domain={[0, capacity]} {...axis} axisLine={false} />
                <Tooltip {...tooltip} cursor={{ stroke: 'var(--admin-muted)' }} />
                <ReferenceLine y={capacity} stroke='var(--admin-muted)' />
                {scope.map(play => (
                  <Line key={play.id} type='stepAfter' dataKey={`sum-${play.id}`} name={short(play.id)} stroke={color(play.id)}
                    isAnimationActive={false} strokeWidth={2.5} dot={timeline.length < 3} activeDot={{ r: 5 }} />
                ))}
              </LineChart>
            </Chart>
            {legend()}
          </ChartCard>

          <ChartCard title='Gebuchte und freigegebene Plätze pro Tag'
            hint='Neue Plätze stehen über der Nulllinie, Rückgaben darunter. Wird ein Platz erneut gebucht, zählt er wieder als Zugang.'
            table={{ head: ['Tag', 'Gebucht', 'Freigegeben', 'Saldo', 'Neue Buchungen', 'Stornos'], rows: stats.days.map(day => [shortDay(day.date), day.seats, day.released, day.seats - day.released, day.bookings, day.cancellations]) }}>
            <p className='admin-summary'>
              <span><strong>{number(totals.addedSeats)}</strong> {totals.addedSeats === 1 ? 'Platz' : 'Plätze'} gebucht</span>
              <span><strong>{number(totals.cancelledSeats)}</strong> durch Stornos frei</span>
              <span><strong>{number(totals.releasedSeats - totals.cancelledSeats)}</strong> durch Änderungen frei</span>
            </p>
            <Chart tall>
              <BarChart data={timeline} stackOffset='sign' margin={{ top: 8, right: 4, bottom: 0, left: -26 }}>
                {grid}
                <XAxis dataKey='date' interval='preserveStartEnd' minTickGap={16} {...axis} />
                <YAxis allowDecimals={false} padding={{ bottom: totals.releasedSeats ? 16 : 0 }} {...axis} axisLine={false} />
                <Tooltip {...tooltip} />
                <ReferenceLine y={0} stroke='var(--admin-muted)' />
                {scope.map(play => (
                  <Bar key={play.id} stackId='day' dataKey={`new-${play.id}`} name={short(play.id)} fill={color(play.id)}
                    isAnimationActive={false} stroke='var(--admin-surface)' strokeWidth={1} maxBarSize={40} />
                ))}
                <Bar stackId='day' dataKey='released' name='Freigegeben' fill='var(--admin-bad)' maxBarSize={40} isAnimationActive={false}>
                  <LabelList dataKey='released' position='top' fill='var(--admin-bad)' fontSize={10}
                    formatter={value => value ? Math.abs(Number(value)) : ''} />
                </Bar>
              </BarChart>
            </Chart>
            {legend(true)}
          </ChartCard>
        </>
      )}

      <ChartCard title='Wann wird gebucht?' hint='Alle Buchungen einschließlich späterer Stornos, nach Wochentag und Uhrzeit in Zweistundenblöcken.'>
        <div className='admin-table-scroll'>
          <table className='admin-heat' style={{ '--c': accent } as React.CSSProperties}>
            <thead><tr><th><span className='sr-only'>Tag</span></th>{Array.from({ length: 12 }, (_, block) => <th key={block}>{block * 2}</th>)}</tr></thead>
            <tbody>
              {stats.heat.map((blocks, day) => (
                <tr key={WEEKDAYS[day]}>
                  <th scope='row'>{WEEKDAYS[day]}</th>
                  {blocks.map((count, block) => (
                    <td key={block} title={`${WEEKDAYS[day]} ${block * 2}–${block * 2 + 2} Uhr: ${count} Buchungen`}
                      style={{ '--heat': `${count ? 22 + count / heatMax * 78 : 0}%` } as React.CSSProperties}>
                      {count || ''}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </ChartCard>

      <div className='admin-columns'>
        <ChartCard title='Nach Uhrzeit' table={{ head: ['Uhr', 'Buchungen'], rows: stats.hours.map(item => [`${item.hour}:00`, item.bookings]) }}>
          <Counts data={stats.hours} x='hour' color={accent} interval={2} />
        </ChartCard>
        <ChartCard title='Nach Wochentag' table={{ head: ['Tag', 'Buchungen'], rows: stats.weekdays.map(item => [item.label, item.bookings]) }}>
          <Counts data={stats.weekdays} x='label' color={accent} interval={0} />
        </ChartCard>
        <ChartCard title='Gruppengrößen' hint='Ursprüngliche Gruppengröße bei der Buchung, einschließlich späterer Stornos.'
          table={{ head: ['Personen', 'Buchungen', 'Plätze'], rows: stats.groupSizes.map(item => [item.size, item.bookings, item.seats]) }}>
          <Counts data={stats.groupSizes} x='size' color={accent} interval={0} />
        </ChartCard>
        <ChartCard title='Wie früh wird gebucht?' hint='Tage zwischen Buchung und Vorstellung, einschließlich späterer Stornos.'
          table={{ head: ['Tage vorher', 'Buchungen'], rows: stats.leadTimes.map(item => [item.label, item.bookings]) }}>
          <Counts data={stats.leadTimes} x='label' color={accent} interval={0} />
        </ChartCard>
      </div>

      <div className='admin-columns'>
        <ChartCard title='Beliebteste Plätze'
          hint={scope.length > 1 ? `Je kräftiger, desto öfter belegt (bis zu ${scope.length} Vorstellungen).` : 'Farbig: belegt.'}>
          <div className='admin-seatmap admin-seatheat' style={{ '--c': accent } as React.CSSProperties}>
            <p className='admin-stage'>Bühne</p>
            {stats.rows.map((row, rowIndex) => (
              <div key={row.row} className='admin-seatrow'>
                <span aria-hidden='true'>{row.row}</span>
                {Array.from({ length: SEATS_PER_ROW }, (_, column) => {
                  const seat = rowIndex * SEATS_PER_ROW + column
                  if (seat >= stats.positions || BLOCKED_SEATS.includes(seat)) return <i key={seat} />
                  const count = stats.seatUse.get(seat) || 0
                  return (
                    <b key={seat} title={`${seatLabel(seat)}: ${count} von ${scope.length}`}
                      style={{ '--heat': `${count ? 25 + count / scope.length * 75 : 0}%` } as React.CSSProperties}>{column + 1}</b>
                  )
                })}
              </div>
            ))}
          </div>
        </ChartCard>
        <ChartCard title='Auslastung je Reihe' hint='Reihe A ist direkt an der Bühne.'>
          <ul className='admin-rows' style={{ '--c': accent } as React.CSSProperties}>
            {stats.rows.map(row => (
              <li key={row.row}>
                <strong>{row.row}</strong>
                <div className='admin-meter' aria-hidden='true'><i style={{ width: `${row.share * 100}%` }} /></div>
                <span>{percent(row.share)}<small>{row.taken}/{row.available}</small></span>
              </li>
            ))}
          </ul>
        </ChartCard>
      </div>

      <ChartCard title='Wann kommen die Gäste?' hint='Eingelassene Personen in Fünf-Minuten-Schritten, relativ zum Beginn (0).'
        table={stats.arrivals.guests ? { head: ['Minuten', 'Gäste'], rows: arrivalData.map(item => [item.label, item.guests]) } : undefined}>
        {stats.arrivals.guests === 0 || median === null ? <p className='admin-empty'>Erscheint nach dem ersten Einlass.</p> : (
          <>
            <p className='admin-summary'>
              <span><strong>{number(Math.abs(median))} Min.</strong> {median <= 0 ? 'vor' : 'nach'} Beginn (Median)</span>
              <span><strong>{percent(stats.arrivals.early)}</strong> vor Beginn da</span>
            </p>
            <Counts data={arrivalData} x='label' y='guests' name='Gäste' color={accent} />
          </>
        )}
      </ChartCard>
    </div>
  )
}
