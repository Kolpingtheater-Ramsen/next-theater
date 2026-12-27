import { defineCloudflareConfig } from '@opennextjs/cloudflare'
import staticAssetsIncrementalCache from '@opennextjs/cloudflare/overrides/incremental-cache/static-assets-incremental-cache'

// Only prerendered pages use this read-only cache. Tickets and administration are dynamic.
export default defineCloudflareConfig({
  incrementalCache: staticAssetsIncrementalCache,
})
