import { NextResponse } from 'next/server'
import type { D1Database } from '@/types/env'
import type { BookingWithSeats } from '@/types/database'

// Keep internal request keys and provider state out of all ticket responses.
export function admissionTicket(booking: BookingWithSeats) {
  const { id, play_id, name, status, checked_in_at, version, seats, checked_in_seats, play } = booking
  return { id, play_id, name, status, checked_in_at, version, seats, checked_in_seats, play }
}

export function guestTicket(booking: BookingWithSeats) {
  const { email, email_status, admission_token, created_at, cancelled_at } = booking
  return { ...admissionTicket(booking), email, email_status, admission_token, created_at, cancelled_at }
}

export async function readBody(request: Request): Promise<Record<string, unknown>> {
  const value = await request.json().catch(() => null)
  return value && typeof value === 'object' && !Array.isArray(value) ? value as Record<string, unknown> : {}
}

export function ticketJson(body: unknown, status = 200) {
  return NextResponse.json(body, { status, headers: { 'Cache-Control': 'no-store, private', 'Referrer-Policy': 'no-referrer', 'X-Robots-Tag': 'noindex, nofollow' } })
}

export function sameOrigin(request: Request) {
  const origin = request.headers.get('origin')
  return (!origin || origin === new URL(request.url).origin) && request.headers.get('sec-fetch-site') !== 'cross-site'
}

export async function digest(value: string) {
  return Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(value))))
    .map(b => b.toString(16).padStart(2, '0')).join('')
}

export async function rateLimit(db: D1Database, key: string, max: number, windowSeconds: number) {
  const now = Math.floor(Date.now() / 1000)
  const hashed = await digest(key)
  const row = await db.prepare(`INSERT INTO ticket_rate_limits (key, hits, resets_at) VALUES (?, 1, ?)
    ON CONFLICT(key) DO UPDATE SET hits = CASE WHEN resets_at <= ? THEN 1 ELSE hits + 1 END,
    resets_at = CASE WHEN resets_at <= ? THEN ? ELSE resets_at END RETURNING hits`)
    .bind(hashed, now + windowSeconds, now, now, now + windowSeconds).first<{ hits: number }>()
  return !!row && row.hits <= max
}
