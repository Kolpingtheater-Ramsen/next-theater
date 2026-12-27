import assert from 'node:assert/strict'
import { createRequire } from 'node:module'
import test from 'node:test'
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'

const require = createRequire(import.meta.url)
const { build } = require(require.resolve('esbuild', { paths: [require.resolve('wrangler')] }))
const compiled = await build({
  entryPoints: ['src/components/booking/TicketSeatMap.tsx'], bundle: true, write: false,
  format: 'esm', platform: 'node', jsx: 'automatic', tsconfig: 'tsconfig.json', loader: { '.css': 'empty' },
})
const { default: TicketSeatMap } = await import(`data:text/javascript;base64,${Buffer.from(compiled.outputFiles[0].text).toString('base64')}`)
const render = (capacity, seats) => renderToStaticMarkup(createElement(TicketSeatMap, { capacity, seats }))
const marked = html => [...html.matchAll(/title="Dein Platz ([A-Z]\d+)"/g)].map(match => match[1])

test('the ticket locates only its own seats, including both sides of the aisle and row H', () => {
  const html = render(78, [1, 4, 5, 32, 79])
  assert.deepEqual(marked(html), ['A2', 'A5', 'A6', 'D3', 'H10'])
  assert.match(html, /Blick zur Bühne.*A5 links vom Mittelgang, A6 rechts vom Mittelgang/)
  assert.equal(html.match(/class="ticket-plan-seat"/g).length, 78)
  assert.doesNotMatch(html, /title="(?:Dein Platz|Platz) (?:A1|A10)"|<button|<input/)
})

test('the ticket respects partial rows and ignores unavailable seats', () => {
  const html = render(13, [0, 9, 14, 15])
  assert.deepEqual(marked(html), ['B5'])
  assert.equal(html.match(/class="ticket-plan-seat"/g).length, 13)
  assert.doesNotMatch(html, /B6/)
})

test('the map is omitted when no seat can be shown', () => {
  assert.equal(render(78, []), '')
  assert.equal(render(68, [0, 9, 79]), '')
})

test('admission shows the same seats in row order without repeating the guest heading', () => {
  const seats = [79, 5, 4, 1]
  const html = renderToStaticMarkup(createElement(TicketSeatMap, { capacity: 78, seats, admission: true }))
  const highlighted = [...html.matchAll(/title="Reservierter Platz ([A-Z]\d+)"/g)].map(match => match[1])
  assert.deepEqual(highlighted, ['A2', 'A5', 'A6', 'H10'])
  assert.deepEqual(highlighted, marked(render(78, seats)))
  assert.match(html, /A5 links vom Mittelgang, A6 rechts vom Mittelgang/)
  assert.doesNotMatch(html, /Hier sitzt du|<button|<input/)
  assert.deepEqual(seats, [79, 5, 4, 1])
})
