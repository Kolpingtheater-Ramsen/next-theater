import type { NextConfig } from 'next'
import { setupDevPlatform } from '@cloudflare/next-on-pages/next-dev'

const nextConfig: NextConfig = {
  webpack(config) {
    // Resend's optional React renderer is unused. We supply both HTML and text.
    config.resolve.alias['@react-email/render'] = false
    return config
  },
  async headers() {
    const headers = [
      { key: 'Cache-Control', value: 'private, no-store, no-transform' },
      { key: 'Referrer-Policy', value: 'no-referrer' },
      { key: 'X-Content-Type-Options', value: 'nosniff' },
      { key: 'X-Robots-Tag', value: 'noindex, nofollow' },
    ]
    if (process.env.NODE_ENV === 'production') {
      headers.push({
        key: 'Content-Security-Policy',
        value: "script-src 'self' 'unsafe-inline'; frame-ancestors 'none'; base-uri 'self'; object-src 'none'; form-action 'self'",
      })
    }
    return ['/admin/:path*', '/booking/view/:path*', '/booking/vorab'].map(source => ({ source, headers }))
  },
  async redirects() {
    return [
      { source: '/engagementpreis-2026', destination: '/', permanent: true },
      // The check-in history is part of the admission page now.
      { source: '/admin/history', destination: '/admin/scan', permanent: false },
    ]
  },
  images: {
    unoptimized: false,
  },
}

// Setup development platform in an async context
if (process.env.NODE_ENV === 'development') {
  ;(async () => {
    await setupDevPlatform()
  })()
}

export default nextConfig
