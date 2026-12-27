'use client'

import { useEffect, useState } from 'react'

// Keep the server output stable during hydration and stop ticking at the event.
export function useClock(periodMs: number, stopAt = Infinity) {
  const [now, setNow] = useState<number | null>(null)
  useEffect(() => {
    const tick = () => {
      const current = Date.now()
      setNow(current)
      if (current < stopAt) timer = window.setTimeout(tick, Math.min(periodMs, stopAt - current))
    }
    let timer = window.setTimeout(tick, 0)
    return () => window.clearTimeout(timer)
  }, [periodMs, stopAt])
  return now
}
