import type { NextConfig } from 'next'
import { initOpenNextCloudflareForDev } from '@opennextjs/cloudflare'

const nextConfig: NextConfig = {
  poweredByHeader: false,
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
  // Posters and thumbnails are optimized by the build scripts and served by ASSETS.
  images: {
    unoptimized: true,
  },
}

if (process.env.NODE_ENV === 'development') {
  void initOpenNextCloudflareForDev()
}

export default nextConfig
