import test from 'node:test'
import assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'

const base = process.env.TICKET_TEST_URL
if (base && !['localhost', '127.0.0.1'].includes(new URL(base).hostname)) throw Error('These tests only run against an isolated local database.')

test('ticket lifecycle on local D1', { skip: !base }, async t => {
  const run = randomUUID()
  const booking = (playId, seats, email = `${randomUUID()}@example.invalid`) => ({ playId, seats, email, name: 'Lokaler Tickettest', requestKey: randomUUID() })
  async function api(path, method = 'GET', body, headers = {}) {
    const response = await fetch(`${base}${path}`, { method, headers: { 'Content-Type': 'application/json', ...headers }, ...(body && { body: JSON.stringify(body) }) })
    return { status: response.status, data: await response.json(), headers: response.headers }
  }
  const performances = await api('/api/plays')
  const plays = performances.data.plays.filter(p => p.id.startsWith('romeo-julia-2026'))
  const upcoming = ['2026-12-27 17:00', '2026-12-27 19:30', '2026-12-28 17:00', '2026-12-28 19:30']
    .filter(date => Date.parse(date.replace(' ', 'T') + ':00+01:00') > Date.now())
  assert.deepEqual(plays.map(p => `${p.date} ${p.time}`), upcoming)
  assert.ok(plays.every(p => p.total_seats === 78 && p.duration_minutes === 50))
  const adminLogin = await api('/api/admin/login', 'POST', { password: process.env.TICKET_TEST_ADMIN_PASSWORD || 'local-ticket-test-only' })
  assert.equal(adminLogin.status, 200)
  const adminCookie = adminLogin.headers.get('set-cookie').split(';')[0]
  await t.test('short session by default and a persistent, revocable session on request', async () => {
    assert.ok(adminLogin.headers.get('set-cookie').includes('Max-Age=86400'))
    const login = await api('/api/admin/login', 'POST', { password: process.env.TICKET_TEST_ADMIN_PASSWORD || 'local-ticket-test-only', remember: true })
    const setCookie = login.headers.get('set-cookie')
    assert.ok(setCookie?.includes('Max-Age=2592000') && /httponly/i.test(setCookie) && /samesite=lax/i.test(setCookie))
    assert.ok(login.headers.get('cache-control').includes('no-store'))
    const headers = { Cookie: setCookie.split(';')[0] }
    for (const [query, destination] of [['', '/admin/dashboard'], ['?weiter=vorab', '/booking/vorab'], ['?weiter=unbekannt', '/admin/dashboard']]) {
      const page = await fetch(base + '/admin' + query, { headers, redirect: 'manual' })
      assert.equal(page.status, 307)
      assert.equal(new URL(page.headers.get('location'), base).pathname, destination)
    }
    const logout = await api('/api/admin/logout', 'POST', {}, headers)
    assert.ok(logout.headers.get('set-cookie').includes('Max-Age=0'))
    assert.equal((await api('/api/admin/plays', 'GET', undefined, headers)).status, 401)
    assert.equal((await fetch(base + '/admin', { headers, redirect: 'manual' })).status, 200)
    assert.equal((await api('/api/admin/plays', 'GET', undefined, { Cookie: adminCookie })).status, 200)
  })
  await t.test('the administration routes require a session', async () => {
    for (const [path, method] of [['plays', 'GET'], ['plays', 'POST'], ['plays', 'PUT'], ['plays', 'DELETE'],
      ['bookings', 'GET'], ['bookings/purge', 'DELETE'], ['bookings/local', 'DELETE'], ['analytics', 'GET'],
      ['tickets', 'GET'], ['checkin', 'POST'], ['checkout', 'POST'], ['wallet/sync', 'POST']]) {
      assert.equal((await api('/api/admin/' + path, method)).status, 401, path)
    }
  })
  const schedule = { title: 'Test', date: '2030-12-29', time: '19:30', display_date: 'Test', total_seats: 68 }
  const admin = { Cookie: adminCookie }
  await t.test('validate the schedule and allow changes only to existing empty performances', async () => {
    for (const change of [{ date: '2030-02-29' }, { time: '24:00' }, { total_seats: 0 }, { total_seats: 1.5 }, { total_seats: 259 }, { title: ' ' }]) {
      assert.equal((await api('/api/admin/plays', 'POST', { ...schedule, ...change }, admin)).status, 400)
    }
    const { id } = (await api('/api/admin/plays', 'POST', schedule, admin)).data
    assert.equal((await api('/api/admin/plays', 'PUT', { ...schedule, id, total_seats: 1 }, admin)).status, 200)
    const stale = await api('/api/bookings', 'POST', { ...booking(id, [1]), schedule: JSON.stringify(['Test', schedule.date, schedule.time, 'Test', 68]) })
    assert.equal(stale.status, 409)
    assert.equal(stale.data.code, 'changed')
    assert.equal((await api('/api/bookings', 'POST', booking(id, [2]))).status, 400)
    assert.equal((await api('/api/admin/plays', 'DELETE', { id }, admin)).status, 200)
    assert.equal((await api('/api/admin/plays', 'DELETE', { id }, admin)).status, 404)
    assert.equal((await api('/api/admin/plays', 'PUT', { ...schedule, id }, admin)).status, 404)
  })
  const fixture = await api('/api/admin/plays', 'POST', { title: `Lokaler Test ${run}`, date: '2030-12-29', time: '19:30', display_date: 'Lokaler Test', total_seats: 68 }, { Cookie: adminCookie })
  assert.equal(fixture.status, 200)
  const play = fixture.data.id
  const payload = booking(play, [20, 21], `lifecycle-${run}@example.invalid`)
  let current, cookie
  await t.test('Romeo & Julia reservations follow the public opening and use the shared seat inventory', { skip: !plays.length }, async () => {
    const beforeOpening = Date.now() < Date.parse('2026-12-01T00:00:00+01:00')
    const early = booking(plays[0].id, [79])
    const anonymous = await api('/api/bookings', 'POST', early)
    if (beforeOpening) {
      assert.equal(anonymous.status, 403)
      assert.equal((await api('/api/bookings?preview=winter', 'POST', early)).status, 403)
    }
    const reserved = beforeOpening ? await api('/api/bookings', 'POST', early, { Cookie: adminCookie }) : anonymous
    assert.equal(reserved.status, 201)
    assert.equal(reserved.data.emailStatus, 'not_configured')
    assert.ok((await api(`/api/plays/${early.playId}/seats`)).data.bookedSeats.includes(79))
    assert.equal((await api(`/api/bookings/${reserved.data.bookingId}`, 'DELETE', { version: 0 })).status, 200)
    assert.ok(!(await api(`/api/plays/${early.playId}/seats`)).data.bookedSeats.includes(79))
  })
  await t.test('reject blocked seats, duplicate seat numbers, too many seats and cross-origin requests', async () => {
    for (const seats of [[0], [9], [70], [1, 1], [1, 2, 3, 4, 5, 6]]) assert.equal((await api('/api/bookings', 'POST', booking(play, seats))).status, 400)
    assert.equal((await api('/api/bookings', 'POST', payload, { Origin: 'https://unrelated.invalid' })).status, 403)
  })
  await t.test('create, retry and separate admission from management access', async () => {
    const created = await api('/api/bookings', 'POST', payload)
    assert.equal(created.status, 201)
    assert.equal(created.data.emailStatus, 'not_configured')
    const repeated = await api('/api/bookings', 'POST', payload)
    assert.equal(repeated.status, 200)
    assert.equal(repeated.data.bookingId, created.data.bookingId)
    const read = await api(`/api/bookings/${created.data.bookingId}`)
    current = read.data.booking
    assert.ok(!('request_key' in current) && !('wallet_issued' in current))
    assert.ok(current.admission_token && !current.id.includes(current.admission_token))
    assert.equal((await api(`/api/bookings/KTR1:${current.admission_token}`)).status, 404)
    assert.ok(read.headers.get('cache-control').includes('no-store'))
    assert.equal(read.data.walletAvailable, false)
    assert.equal((await api(`/api/bookings/${current.id}/wallet`, 'POST', {})).status, 503)
    const email = await api(`/api/bookings/${current.id}/email`, 'POST', {})
    assert.equal(email.status, 503)
    assert.equal(email.data.emailStatus, 'not_configured')
  })
  await t.test('a confirmed booking protects the schedule and its seats', async () => {
    assert.equal((await api('/api/admin/plays', 'PUT', { ...schedule, id: play }, admin)).status, 409)
    assert.equal((await api('/api/admin/plays', 'DELETE', { id: play }, admin)).status, 409)
    assert.equal((await api(`/api/admin/bookings/${current.id}`, 'DELETE', {}, admin)).status, 409)
    assert.deepEqual((await api(`/api/bookings/${current.id}`)).data.booking.seats, [20, 21])
    assert.equal((await api('/api/admin/analytics', 'GET', undefined, admin)).status, 200)
    assert.equal((await api('/api/admin/wallet/sync', 'POST', {}, admin)).data.enabled, false)
    assert.equal((await api('/api/admin/bookings/purge', 'DELETE', {}, admin)).data.deletedBookings, 0)
  })
  await t.test('update, prevent stale changes and preserve selected seats', async () => {
    const withGaps = await api(`/api/bookings/${current.id}`, 'PATCH', { seats: [21, 22, 23], version: 0 })
    assert.equal(withGaps.status, 200)
    assert.deepEqual(withGaps.data.booking.seats, [21, 22, 23])
    const updated = await api(`/api/bookings/${current.id}`, 'PATCH', { seats: [20, 21, 22], version: withGaps.data.booking.version })
    assert.equal(updated.status, 200)
    assert.deepEqual(updated.data.booking.seats, [20, 21, 22])
    current = updated.data.booking
    assert.ok(!('request_key' in current) && !('wallet_sync_pending' in current))
    const stale = await api(`/api/bookings/${current.id}`, 'PATCH', { seats: [24], version: 0 })
    assert.equal(stale.status, 409)
    assert.equal(stale.data.code, 'changed')
  })
  await t.test('partial seat release can leave a gap without blocking the guest', async () => {
    const reduced = await api(`/api/bookings/${current.id}`, 'PATCH', { seats: [20, 22], version: current.version })
    assert.equal(reduced.status, 200)
    assert.deepEqual(reduced.data.booking.seats, [20, 22])
    current = reduced.data.booking
  })
  await t.test('concurrent requests cannot reserve one seat twice', async () => {
    const results = await Promise.all([api('/api/bookings', 'POST', booking(play, [30])), api('/api/bookings', 'POST', booking(play, [30]))])
    assert.deepEqual(results.map(r => r.status).sort(), [201, 409])
    assert.equal(results.find(r => r.status === 409).data.code, 'seat_conflict')
  })
  await t.test('concurrent same-email requests yield one booking', async () => {
    const email = `duplicate-${run}@example.invalid`
    const results = await Promise.all([api('/api/bookings', 'POST', booking(play, [31], email)), api('/api/bookings', 'POST', booking(play, [34], email))])
    assert.deepEqual(results.map(r => r.status).sort(), [201, 409])
    assert.equal(results.find(r => r.status === 409).data.code, 'duplicate_booking')
  })
  await t.test('replayed simultaneous requests return the same booking', async () => {
    const same = booking(play, [40])
    const results = await Promise.all([api('/api/bookings', 'POST', same), api('/api/bookings', 'POST', same)])
    assert.ok(results.every(r => r.status === 200 || r.status === 201), JSON.stringify(results.map(r => ({status:r.status,data:r.data}))))
    assert.equal(results[0].data.bookingId, results[1].data.bookingId)
  })
  await t.test('server accepts gaps, separated groups and middle seats', async () => {
    for (const seats of [[2], [1, 8], [12]]) {
      const result = await api('/api/bookings', 'POST', booking(play, seats))
      assert.equal(result.status, 201, JSON.stringify(result.data))
      assert.deepEqual((await api(`/api/bookings/${result.data.bookingId}`)).data.booking.seats, seats)
    }
  })
  await t.test('concurrent disjoint bookings both succeed even when they leave a gap', async () => {
    const results = await Promise.all([
      api('/api/bookings', 'POST', booking(play, [50, 51])),
      api('/api/bookings', 'POST', booking(play, [53, 54])),
    ])
    assert.deepEqual(results.map(r => r.status).sort(), [201, 201])
    const occupied = (await api(`/api/plays/${play}/seats`)).data.bookedSeats
    assert.ok(occupied.includes(51) && occupied.includes(53))
    assert.ok(!occupied.includes(52))
  })
  await t.test('admin session rejects forged credentials and supports admission-only scanning', async () => {
    assert.equal((await api('/api/admin/bookings', 'GET', undefined, { Authorization: `Bearer ${Buffer.from(JSON.stringify({ role: 'admin', exp: Date.now() + 86400000 })).toString('base64')}` })).status, 401)
    const login = await api('/api/admin/login', 'POST', { password: process.env.TICKET_TEST_ADMIN_PASSWORD || 'local-ticket-test-only' })
    assert.equal(login.status, 200)
    cookie = login.headers.get('set-cookie').split(';')[0]
    const scanned = await api(`/api/admin/tickets?code=${encodeURIComponent(`KTR1:${current.admission_token}`)}`, 'GET', undefined, { Cookie: cookie })
    assert.equal(scanned.data.booking.id, current.id)
    assert.ok(!('email' in scanned.data.booking) && !('admission_token' in scanned.data.booking))
    assert.equal((await api('/api/admin/checkin', 'POST', { bookingId: current.id }, { Cookie: cookie })).status, 200)
    current = (await api(`/api/bookings/${current.id}`)).data.booking
    assert.equal(current.status, 'checked_in')
    const confirmed = await api(`/api/admin/bookings?playId=${play}&status=confirmed`, 'GET', undefined, { Cookie: cookie })
    assert.equal(confirmed.status, 200)
    assert.ok(confirmed.data.bookings.length > 0)
    assert.ok(confirmed.data.bookings.every(b => b.status === 'confirmed' && b.id !== current.id))
    assert.ok(confirmed.headers.get('cache-control').includes('no-store'))
    const csv = await fetch(`${base}/api/admin/bookings?playId=${play}&status=confirmed&format=csv`, { headers: { Cookie: cookie } })
    assert.equal(csv.status, 200)
    assert.ok(csv.headers.get('cache-control').includes('no-store'))
    const csvText = await csv.text()
    assert.ok(!csvText.includes(current.id))
    assert.ok(confirmed.data.bookings.every(b => csvText.includes(b.id)))
    assert.equal((await api(`/api/bookings/${current.id}`, 'DELETE', { version: current.version })).status, 409)
    assert.equal((await api('/api/admin/checkout', 'POST', { bookingId: current.id }, { Cookie: cookie })).status, 200)
    current = (await api(`/api/bookings/${current.id}`)).data.booking
  })
  await t.test('admit 3/5, scan again, admit the rest and undo only that second group', async () => {
    const created = await api('/api/bookings', 'POST', booking(play, [60, 61, 62, 63, 64]))
    assert.equal(created.status, 201)
    const bookingId = created.data.bookingId
    const change = (path, seats, version) => api(`/api/admin/${path}`, 'POST', { bookingId, seats, version }, { Cookie: cookie })
    for (const invalid of [[], [60, 60], [65]]) assert.equal((await change('checkin', invalid, 0)).status, 400)
    const first = await change('checkin', [60, 62, 64], 0)
    assert.equal(first.status, 200)
    assert.equal(first.data.booking.status, 'confirmed')
    assert.deepEqual(first.data.booking.checked_in_seats, [60, 62, 64])
    assert.equal((await change('checkin', [61], 0)).status, 409)
    assert.equal((await change('checkin', [60], 1)).status, 409)
    assert.equal((await change('checkin')).status, 409)
    assert.equal((await api(`/api/bookings/${bookingId}`, 'DELETE', { version: 1 })).status, 409)
    assert.equal((await api(`/api/bookings/${bookingId}`, 'PATCH', { version: 1, seats: [61] })).status, 409)
    assert.ok(!('request_key' in first.data.booking) && !('email' in first.data.booking))
    const code = (await api(`/api/bookings/${bookingId}`)).data.booking.admission_token
    const scan = await api(`/api/admin/tickets?code=KTR1:${code}`, 'GET', undefined, { Cookie: cookie })
    assert.deepEqual(scan.data.booking.checked_in_seats, [60, 62, 64])
    const all = await change('checkin', [61, 63], scan.data.booking.version)
    assert.equal(all.data.booking.status, 'checked_in')
    assert.equal(all.data.booking.checked_in_seats.length, 5)
    const undo = await change('checkout', [61, 63], all.data.booking.version)
    assert.equal(undo.data.booking.status, 'confirmed')
    assert.deepEqual(undo.data.booking.checked_in_seats, [60, 62, 64])
    const reset = await change('checkout', [60, 62, 64], undo.data.booking.version)
    assert.equal(reset.data.booking.checked_in_at, null)
    assert.deepEqual(reset.data.booking.checked_in_seats, [])
  })
  await t.test('export guest input as plain text in CSV', async () => {
    const sample = { ...booking(play, [4]), name: '+Test, Gast' }
    const reserved = await api('/api/bookings', 'POST', sample)
    assert.equal(reserved.status, 201)
    const csv = await fetch(`${base}/api/admin/bookings?playId=${play}&format=csv`, { headers: admin })
    assert.ok((await csv.text()).includes(`"'+Test, Gast"`))
  })
  await t.test('cancellation releases seats and logout revokes the session', async () => {
    const cancelled = await api(`/api/bookings/${current.id}`, 'DELETE', { version: current.version })
    assert.equal(cancelled.status, 200)
    assert.ok(!('request_key' in cancelled.data.booking) && !('wallet_sync_pending' in cancelled.data.booking))
    const read = await api(`/api/bookings/${current.id}`)
    assert.equal(read.data.booking.status, 'cancelled')
    assert.deepEqual(read.data.booking.seats, [])
    assert.ok(!('seat_changes' in read.data.booking))
    const availability = await api(`/api/plays/${play}/seats`)
    assert.ok([20, 21, 22].every(seat => !availability.data.bookedSeats.includes(seat)))
    const analytics = await api('/api/admin/analytics', 'GET', undefined, admin)
    assert.equal(analytics.status, 200)
    assert.ok(analytics.headers.get('cache-control').includes('no-store'))
    const history = analytics.data.data.bookings.find(b => b.play_id === play && b.status === 'cancelled')
    assert.deepEqual(Object.keys(history).sort(), ['cancelled_at', 'changes', 'created_at', 'play_id', 'status'])
    assert.deepEqual(history.changes.map(c => [c.before, c.after]), [[2, 3], [3, 2], [2, 0]])
    assert.equal(history.changes.at(-1).at, read.data.booking.cancelled_at)
    assert.doesNotMatch(JSON.stringify(analytics.data), /example\.invalid|Lokaler Tickettest|admission_token|request_key/)
    assert.equal((await api(`/api/admin/bookings/${current.id}`, 'DELETE', {}, admin)).status, 200)
    assert.equal((await api(`/api/bookings/${current.id}`)).status, 404)
    assert.equal((await api('/api/admin/logout', 'POST', {}, admin)).status, 200)
    assert.equal((await api('/api/admin/logout', 'POST', {}, { Cookie: cookie })).status, 200)
    assert.equal((await api('/api/admin/bookings', 'GET', undefined, { Cookie: cookie })).status, 401)
  })
})
