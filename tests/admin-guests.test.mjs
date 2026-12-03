import test from 'node:test'
import assert from 'node:assert/strict'
import { createRequire } from 'node:module'
import { localD1 } from './helpers/d1.mjs'

const require = createRequire(import.meta.url)
const { build } = require(require.resolve('esbuild', { paths: [require.resolve('wrangler')] }))
const load = async entry => {
  const compiled = await build({ entryPoints: [entry], bundle: true, write: false, format: 'esm', platform: 'neutral', tsconfig: 'tsconfig.json' })
  return import(`data:text/javascript;base64,${Buffer.from(compiled.outputFiles[0].text).toString('base64')}`)
}
const guests = await load('src/lib/admin-guests.ts')
const { loadStatsData, summarize } = await load('src/lib/admin-stats.ts')
const { deleteCancelledBooking } = await load('src/lib/db.ts')

test('door search ignores umlaut spelling and word order, and finds seats', () => {
  const guest = { name: 'Schäfer Kerstin Weiß', email: 'k@example.invalid', seats: [23] }
  for (const query of ['schäfer', 'Schaefer', 'schafer', 'kerstin sch', 'weiss', 'k@example', 'C4', 'kerstin c4']) {
    assert.equal(guests.matchesGuest(guest, query), true, query)
  }
  for (const query of ['müller', 'kerstin müller', 'C5']) assert.equal(guests.matchesGuest(guest, query), false, query)
})

test('preselects the running performance for late arrivals, then the next one', () => {
  const plays = [['b', '19:30'], ['a', '17:00']].map(([id, time]) => ({ id, date: '2026-12-27', time }))
  const at = time => guests.currentPerformance(plays, Date.parse(`2026-12-27T${time}:00+01:00`)).id
  assert.equal(at('10:00'), 'a')
  assert.equal(at('18:10'), 'a')
  assert.equal(at('18:20'), 'b')
  assert.equal(at('23:00'), 'b')
  assert.equal(guests.currentPerformance([]), undefined)
})

test('database timestamps are read as UTC', () => {
  assert.equal(guests.databaseTime('2026-12-27 16:00:00').toISOString(), '2026-12-27T16:00:00.000Z')
  assert.equal(guests.databaseTime('2026-12-27T16:00:00.000Z').toISOString(), '2026-12-27T16:00:00.000Z')
})

function fixture(t) {
  const { db, sqlite } = localD1()
  t.after(() => sqlite.close())
  sqlite.prepare("INSERT INTO plays (id,title,date,time,display_date,total_seats) VALUES ('p','T','2030-01-01','19:30','P',78)").run()
  let seat = 1
  const book = (id, status, seats, wallet = [0, 0]) => {
    sqlite.prepare('INSERT INTO bookings (id,play_id,name,email,status,wallet_issued,wallet_sync_pending) VALUES (?,?,?,?,?,?,?)')
      .run(id, 'p', id, `${id}@example.invalid`, status, ...wallet)
    for (let i = 0; i < seats; i++) sqlite.prepare('INSERT INTO booked_seats (booking_id,play_id,seat_number) VALUES (?,?,?)').run(id, 'p', seat++)
  }
  return { db, sqlite, book }
}

test('statistics count bookings once, guests per seat, and expose no personal data', async t => {
  const { db, sqlite, book } = fixture(t)
  book('arrived', 'checked_in', 3)
  book('expected', 'confirmed', 2)
  book('gone', 'cancelled', 0)
  sqlite.prepare("UPDATE bookings SET created_at = '2029-12-01 23:30:00', email = 'Same@example.invalid'").run()
  sqlite.prepare("UPDATE bookings SET checked_in_at = '2030-01-01 18:10:00' WHERE id = 'arrived'").run()
  const data = await loadStatsData(db)
  assert.doesNotMatch(JSON.stringify(data.bookings), /example|arrived|expected/i)
  const stats = summarize(data, 'p', Date.parse('2029-12-02T12:00:00Z'))
  const { bookings, seats, arrivedSeats, cancellations, avgGroup, free, guests: people, repeatGuests, newSeats } = stats.totals
  assert.deepEqual([bookings, seats, arrivedSeats, cancellations, avgGroup, free], [2, 5, 3, 1, 2.5, 73])
  assert.deepEqual([people, repeatGuests, newSeats], [1, 1, 5])
  // 23:30 UTC is already the next day in Ramsen.
  assert.deepEqual(stats.days.map(day => [day.date, day.seats, day.cumulative]), [['2029-12-02', 5, [5]]])
  assert.equal(stats.hours[0].bookings, 2)
  assert.equal(stats.weekdays.find(day => day.label === 'So').bookings, 2)
  assert.deepEqual(stats.groupSizes.map(group => group.bookings), [0, 1, 1, 0, 0])
  assert.deepEqual(stats.leadTimes.filter(bin => bin.bookings).map(bin => [bin.label, bin.bookings]), [['28+', 2]])
  // Check-in at 19:10 local time, 20 minutes before the 19:30 start.
  assert.equal(stats.arrivals.median, -20)
  assert.equal(stats.arrivals.bins.find(bin => bin.from === -20).guests, 3)
  assert.equal(stats.rows.reduce((total, row) => total + row.taken, 0), 5)
  assert.equal(stats.rows.reduce((total, row) => total + row.available, 0), 78)
})

test('statistics cope with performances that have no bookings', async t => {
  const { db } = fixture(t)
  const stats = summarize(await loadStatsData(db))
  assert.equal(stats.totals.bookings, 0)
  assert.equal(stats.totals.avgGroup, 0)
  assert.deepEqual(stats.days, [])
  assert.equal(stats.arrivals.median, null)
})

test('only cancelled bookings can be deleted, and not before Wallet knows', async t => {
  const { db, sqlite, book } = fixture(t)
  book('active', 'confirmed', 1)
  book('inside', 'checked_in', 1)
  book('waiting', 'cancelled', 0, [1, 1])
  book('synced', 'cancelled', 0, [1, 0])
  book('plain', 'cancelled', 0, [0, 1])
  for (const id of ['active', 'inside', 'waiting', 'missing']) assert.equal(await deleteCancelledBooking(db, id), false, id)
  for (const id of ['synced', 'plain']) assert.equal(await deleteCancelledBooking(db, id), true, id)
  assert.deepEqual(sqlite.prepare('SELECT id FROM bookings ORDER BY id').all().map(row => row.id), ['active', 'inside', 'waiting'])
})
