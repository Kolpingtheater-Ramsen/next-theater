'use client'

import { usePathname } from 'next/navigation'
import Script from 'next/script'
import { useEffect, useState } from 'react'

type PageView = { url: string; referrer: string }
type Tracker = { track: (prepare: (data: PageView) => PageView) => void }

// Private ticket links grant access. Never include these paths in analytics,
// even on client-side navigation with a tracker loaded on a public page.
function privatePath(path: string) {
  return /^\/(admin|booking\/(view|vorab))(\/|$)/i.test(path)
}

export default function PublicAnalytics() {
  const path = usePathname()
  const [ready, setReady] = useState(false)
  useEffect(() => {
    if (!ready || !path || privatePath(path)) return
    const tracker = (window as Window & { umami?: Tracker }).umami
    tracker?.track(data => {
      const source = data.referrer ? new URL(data.referrer, location.origin) : null
      const referrer = source && !privatePath(source.pathname) ? source.origin + source.pathname : ''
      return { ...data, url: path, referrer }
    })
  }, [path, ready])

  if (!path || privatePath(path)) return null
  return <Script
    src='https://insights.logge.top/script.js'
    data-website-id='2d621ee9-c326-47aa-af7b-b7bd7df0fd6a'
    data-auto-track='false'
    strategy='afterInteractive'
    onReady={() => setReady(true)}
  />
}
