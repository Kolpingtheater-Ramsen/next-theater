import test from 'node:test'
import assert from 'node:assert/strict'

const base = process.env.TICKET_TEST_URL
if (base && !['localhost', '127.0.0.1'].includes(new URL(base).hostname)) throw Error('Local worker only.')
const get = path => fetch(base + path, { redirect: 'manual' })

test('private HTML stays dynamic and excludes external analytics', { skip: !base }, async () => {
  for (const path of ['/admin', '/admin/dashboard', '/admin/analytics', '/admin/scan', '/admin/plays',
    '/booking/vorab', '/booking/view/booking-example', '/booking/view/booking-example/edit']) {
    const response = await get(path)
    assert.equal(response.status, path === '/booking/vorab' ? 307 : 200, path)
    assert.match(response.headers.get('cache-control'), /private.*no-store.*no-transform/, path)
    assert.equal(response.headers.get('referrer-policy'), 'no-referrer', path)
    assert.match(response.headers.get('content-security-policy'), /frame-ancestors 'none'/, path)
    assert.match(response.headers.get('x-robots-tag'), /noindex/, path)
    assert.doesNotMatch(await response.text(), /insights\.logge\.top|static\.cloudflareinsights\.com/, path)
  }
})

test('old URLs still redirect, static pages and social image come from the packaged cache', { skip: !base }, async () => {
  for (const [path, destination] of [['/booking/vorab', '/admin?weiter=vorab'], ['/admin/history', '/admin/scan'], ['/engagementpreis-2026', '/']]) {
    const response = await get(path)
    assert.equal(response.status, path === '/engagementpreis-2026' ? 308 : 307)
    assert.equal(new URL(response.headers.get('location'), base).href, base + destination)
    await response.body?.cancel()
  }
  for (const path of ['/privacy', '/about', '/api/og']) {
    const response = await get(path)
    assert.equal(response.status, 200)
    assert.equal(response.headers.get('x-nextjs-cache'), 'HIT', path)
    if (path === '/api/og') assert.equal(response.headers.get('content-type'), 'image/png')
    await response.body?.cancel()
  }
})

test('the public booking page has working immutable assets', { skip: !base }, async () => {
  const page = await get('/booking')
  assert.equal(page.status, 200)
  const html = await page.text()
  const file = html.match(/src="(\/_next\/static\/chunks\/[^"?]+\.js)/)?.[1]
  assert.ok(file)
  const asset = await get(file)
  assert.equal(asset.status, 200)
  assert.match(asset.headers.get('cache-control'), /immutable/)
  await asset.body?.cancel()
})
