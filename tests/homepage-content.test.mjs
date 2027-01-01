import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'

const source = readFileSync(new URL('../src/app/page.tsx', import.meta.url), 'utf8')
const bookingSource = readFileSync(new URL('../src/app/booking/BookingFlow.tsx', import.meta.url), 'utf8')
const aboutSource = readFileSync(new URL('../src/app/about/page.tsx', import.meta.url), 'utf8')
const pressSource = readFileSync(new URL('../src/app/presse/page.tsx', import.meta.url), 'utf8')
const timeline = JSON.parse(readFileSync(new URL('../src/data/timeline.json', import.meta.url), 'utf8'))

test('the season ends with a thank-you and a link to the ensemble', () => {
  assert.match(source, /data-home-state='post-show'/)
  assert.match(source, /data-booking-state='closed'/)
  assert.match(source, /Danke fürs Kommen!/)
  assert.match(source, /Romeo &amp; Julia · Ein Minidrama/)
  assert.match(source, /Eure Theatergruppe/)
  assert.match(source, /href='\/team'/)
  assert.doesNotMatch(source, /WinterRelease|PremiereCountdown|bookingHref|Plätze reservieren|Reservierung ab/)
})

test('homepage uses the established social channel URLs', () => {
  assert.match(source, /https:\/\/www\.instagram\.com\/kolpingtheater_ramsen\//)
  assert.match(source, /https:\/\/www\.youtube\.com\/@kolpingtheaterramsen/)
})

test('the removed national nomination is no longer promoted on the site', () => {
  for (const pageSource of [source, aboutSource, pressSource, JSON.stringify(timeline)]) {
    assert.doesNotMatch(pageSource, /Deutschen? Engagementpreis|engagementpreis-2026|Publikumsvoting/i)
  }
  assert.match(pressSource, /Jugend-Engagement-Wettbewerb RLP/)
  assert.ok(timeline.some(entry => entry.header.includes('Jugend-Engagement')))
})

test('homepage preserves the historical productions and repertoire', () => {
  assert.match(source, /Vergangene <span[^>]*>Stücke\.<\/span>/)
  assert.match(source, /Alle Galerien/)
  assert.match(source, /<Marquee items=\{marqueeItems\}/)
  assert.match(source, /<FeaturedProductions items=\{featuredItems\}/)
})

test('the dormant booking flow keeps the original performance details', () => {
  assert.doesNotMatch(bookingSource, /ROMEO_BOOKING_INTRO|Wähle deinen Wunschtermin/)
  assert.doesNotMatch(source, /Wähle deinen Wunschtermin/)
  assert.match(bookingSource, /<p className='ticket-subtitle'>[^\n]*\{durationMinutes\} Minuten[^\n]*ohne Pause/)
  assert.match(bookingSource, /<span className='ticket-badge'>Eintritt frei<\/span>/)
  assert.match(bookingSource, /<p[^>]*>Pfarrheim in Ramsen \(Klosterhof 7\)<\/p>/)
})

test('the thank-you page contains no booking FAQ', () => {
  assert.doesNotMatch(source, /@\/data\/faq\.json/)
  assert.doesNotMatch(source, /romeo-faq|id='faq'/)
})

test('homepage preserves non-current-show sections', () => {
  assert.match(source, /Jugend-Engagement-Preis/)
  assert.match(source, /Kontakt &amp; Anfahrt/)
})
