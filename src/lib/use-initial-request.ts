'use client'

import { useEffect } from 'react'

// Cancel the previous load when leaving the page or changing tickets.
export function useInitialRequest(request: (signal: AbortSignal) => Promise<void>) {
  useEffect(() => {
    const controller = new AbortController()
    void request(controller.signal)
    return () => controller.abort()
  }, [request])
}
