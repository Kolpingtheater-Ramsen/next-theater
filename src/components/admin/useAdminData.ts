'use client'

import { useInitialRequest } from '@/lib/use-initial-request'
import { useCallback, useEffect, useRef, useState } from 'react'
import { useRouter } from 'next/navigation'
import type { BookingWithSeats, Play } from '@/types/database'

export type AdminPlay = Play & { booking_count: number }
type Result = { ok: true; booking: BookingWithSeats } | { ok: false; error: string }

// One snapshot of performances and bookings (including cancelled ones) for all admin pages.
export function useAdminData(refreshMs = 0) {
  const router = useRouter()
  const [plays, setPlays] = useState<AdminPlay[]>([])
  const [bookings, setBookings] = useState<BookingWithSeats[]>([])
  const [updatedAt, setUpdatedAt] = useState<Date | null>(null)
  const [error, setError] = useState('')
  // A response is dropped only if something newer is already shown. On a slow connection
  // an older poll still counts, even while the next one is on its way.
  const issued = useRef(0)
  const shown = useRef(0)

  const reload = useCallback(async (signal?: AbortSignal) => {
    const request = ++issued.current
    try {
      const responses = await Promise.all([
        fetch('/api/admin/plays', { cache: 'no-store', signal }),
        fetch('/api/admin/bookings?include=cancelled', { cache: 'no-store', signal }),
      ])
      if (signal?.aborted) return
      if (responses.some(response => response.status === 401)) { router.replace('/admin'); return }
      const [playData, bookingData] = await Promise.all(responses.map(response => response.json())) as [
        { success: boolean; plays?: AdminPlay[] }, { success: boolean; bookings?: BookingWithSeats[] },
      ]
      if (!playData.success || !bookingData.success) throw new Error('load')
      if (signal?.aborted || request <= shown.current) return
      shown.current = request
      setPlays(playData.plays || [])
      setBookings(bookingData.bookings || [])
      setUpdatedAt(new Date())
      setError('')
    } catch {
      if (!signal?.aborted && request > shown.current) setError('Keine Verbindung. Der angezeigte Stand kann veraltet sein.')
    }
  }, [router])

  useInitialRequest(reload)
  useEffect(() => {
    const refresh = () => { if (!document.hidden) void reload() }
    document.addEventListener('visibilitychange', refresh)
    const timer = refreshMs ? window.setInterval(refresh, refreshMs) : undefined
    return () => {
      document.removeEventListener('visibilitychange', refresh)
      if (timer) window.clearInterval(timer)
    }
  }, [reload, refreshMs])

  const setCheckedIn = useCallback(async (booking: BookingWithSeats, checkedIn: boolean, selection: number[]): Promise<Result> => {
    const bookingId = booking.id
    try {
      const response = await fetch(`/api/admin/${checkedIn ? 'checkin' : 'checkout'}`, {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ bookingId, seats: selection, version: booking.version ?? 0 }),
      })
      if (response.status === 401) { router.replace('/admin'); return { ok: false, error: 'Bitte melde dich erneut an.' } }
      const data = await response.json() as { success?: boolean; booking?: BookingWithSeats; error?: string }
      if (!data.success || !data.booking) {
        void reload()
        return { ok: false, error: data.error || 'Der Status konnte nicht geändert werden.' }
      }
      // Polls already under way may predate this change.
      shown.current = issued.current
      const { status, checked_in_at, version, seats, checked_in_seats } = data.booking
      setBookings(current => current.map(item => item.id === bookingId ? { ...item, status, checked_in_at, version, seats, checked_in_seats } : item))
      return { ok: true, booking: data.booking }
    } catch {
      return { ok: false, error: 'Keine Verbindung. Bitte erneut versuchen.' }
    }
  }, [router, reload])

  return { plays, bookings, updatedAt, error, loading: !updatedAt && !error, reload, setCheckedIn }
}
