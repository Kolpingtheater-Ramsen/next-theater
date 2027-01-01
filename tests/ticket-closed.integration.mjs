import test from 'node:test'
import assert from 'node:assert/strict'

const base = process.env.TICKET_TEST_URL
if (base && !['localhost', '127.0.0.1'].includes(new URL(base).hostname)) throw Error('Local worker only.')

test('the thank-you page replaces the winter campaign even with the old preview flag', { skip: !base }, async () => {
  for (const path of ['/', '/?preview=winter']) {
    const response = await fetch(base + path)
    assert.equal(response.status, 200)
    const html = await response.text()
    assert.match(html, /<title>Danke fürs Kommen!/)
    assert.match(html, /data-home-state="post-show"/)
    assert.match(html, /Eure Theatergruppe/)
    assert.doesNotMatch(html, /Eure Kreativbühne/)
    assert.match(html, /href="\/gallery"/)
    assert.doesNotMatch(html, /href="\/booking|Plätze reservieren|Reservierung notwendig|Buchungsstart/)
  }
})

test('old ticket links and administration redirect privately without passing identifiers on', { skip: !base }, async () => {
  for (const path of ['/booking', '/booking?preview=winter', '/booking/vorab',
    '/booking/view/booking-example?code=private', '/booking/view/booking-example/edit',
    '/admin?weiter=vorab', '/admin/dashboard', '/admin/analytics', '/admin/plays', '/admin/scan']) {
    const response = await fetch(base + path, { redirect: 'manual' })
    assert.equal(response.status, 307, path)
    assert.equal(new URL(response.headers.get('location'), base).href, base + '/', path)
    assert.match(response.headers.get('cache-control'), /no-store/, path)
    assert.equal(response.headers.get('referrer-policy'), 'no-referrer', path)
    assert.doesNotMatch(await response.text(), /insights\.logge\.top|static\.cloudflareinsights\.com/, path)
  }
})

test('all ticket APIs close before validation, authentication or delivery', { skip: !base }, async () => {
  const routes = {
    GET: ['plays', 'plays/test/seats', 'bookings/example', 'admin/analytics', 'admin/bookings',
      'admin/plays', 'admin/tickets'],
    POST: ['bookings', 'bookings?preview=winter', 'bookings/example/email', 'bookings/example/wallet',
      'admin/login', 'admin/logout', 'admin/plays', 'admin/checkin', 'admin/checkout', 'admin/wallet/sync'],
    PATCH: ['bookings/example'],
    PUT: ['admin/plays'],
    DELETE: ['bookings/example', 'admin/plays', 'admin/bookings/example', 'admin/bookings/purge'],
  }
  for (const [method, paths] of Object.entries(routes)) {
    for (const path of paths) {
      const response = await fetch(base + '/api/' + path, { method, redirect: 'manual' })
      assert.equal(response.status, 410, method + ' ' + path)
      assert.match(response.headers.get('cache-control'), /no-store/, path)
      assert.equal(response.headers.get('referrer-policy'), 'no-referrer', path)
      assert.equal(response.headers.get('set-cookie'), null, path)
      const data = await response.json()
      assert.equal(data.success, false)
      assert.equal(data.code, 'ticketing_closed', path)
    }
  }
})
