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
const { loadAdminStats } = await load('src/lib/admin-stats.ts')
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

test('statistics count bookings once and guests per seat', async t => {
  const { db, book } = fixture(t)
  book('arrived', 'checked_in', 3)
  book('expected', 'confirmed', 2)
  book('gone', 'cancelled', 0)
  const stats = await loadAdminStats(db)
  assert.deepEqual(stats.summary, { bookings: 2, seats: 5, arrivedGuests: 3, cancellations: 1, avgGroupSize: 2.5 })
  const play = stats.plays.find(item => item.play_id === 'p')
  assert.deepEqual([play.bookings, play.seats, play.arrived_guests, play.cancellations], [2, 5, 3, 1])
  const empty = stats.plays.find(item => item.play_id !== 'p')
  assert.deepEqual([empty.bookings, empty.seats, empty.arrived_guests, empty.cancellations], [0, 0, 0, 0])
  assert.equal(stats.days.reduce((sum, day) => sum + day.seats, 0), 5)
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
