# Kolpingtheater Ramsen

The website, ticket desk and admission scanner run on the `next-theater`
Cloudflare Worker. [Deployment and rollback](docs/workers.md) explains the
production route, the separate Wallet worker and the test environment.

### Tech stack

- Next.js 16 App Router, Turbopack and OpenNext for Cloudflare
- TypeScript, React server and client components, Tailwind CSS
- Cloudflare D1 for reservations, seats and revocable sessions
- Workers Static Assets for public images, immutable bundles and prerendered pages

### Key features

- Post-show thank-you for Romeo & Julia, repertoire and past production galleries
- About “Chronik” timeline (newest first) and group photo
- Team
  - Ensemble, Tech & Crew, Former members
  - Placeholder avatars supported via `placeholderAvatar`
  - Person page merges roles (actor) and jobs (tech) when someone does both
- Gallery
  - Show list sourced from `src/data/timeline.json`
  - Per‑show masonry layout (CSS columns) using image metadata
  - Lightbox with caption, next/prev, close, download, and a loading spinner
- Booking system (closed for the season, including guest links and administration)
  - Online seat reservation with visual seat selection
  - QR code tickets for event check-in
  - Calendar integration (iOS, Android, Desktop)
  - Print-optimized ticket view with dark theme support
  - Personal ticket links, seating maps and admission by individual seat
  - Admin login for 24 hours, with an optional 30-day session
- Theme toggle (dark/light) with `[data-theme]` tokens and light‑mode overrides

### Prerequisites

- Node.js 24 (see `.node-version`) and pnpm 11 (see `package.json`)

### Local development

```bash
pnpm install --frozen-lockfile
pnpm exec wrangler d1 migrations apply DB --local
pnpm dev
```

Open http://localhost:3000. Use a fresh local D1 database on first setup.
For local ticket tests set `TICKETING_ENABLED=true` and a test admin password hash in `.dev.vars` as shown in `.dev.vars.example`.
Keep real mail, Discord and Wallet credentials out of local tests.

The optional Docker image runs a local Wrangler preview with a local D1 database.
Publish it on loopback only. Data is temporary when the container is removed.

```sh
docker build -t next-theater-preview .
docker run --rm --init -p 127.0.0.1:3000:3000 next-theater-preview
```

The build excludes `.dev.vars`, local databases and exports. To test the admin
login in Docker, create a local-only `.dev.vars` with `TICKETING_ENABLED=true` and a test password hash and
add `--mount "type=bind,source=$PWD/.dev.vars,target=/app/.dev.vars,readonly"`
before the image name.

### Project structure

- `src/app/`
  - `layout.tsx`: global shell, header with theme toggle
  - `page.tsx`: home hero/poster
  - `about/`: About page and timeline
  - `team/`: team listing, person pages, slideshow
  - `gallery/`: galleries per show with `ClientGrid` and `Lightbox`
- `src/data/`: JSON data (`timeline.json`, `team.json`, `images.json`, `pics.json`)
- `public/img/`: images, banners, avatars, gallery assets

### Theming

Semantic tokens (`--color-site-*`, `--color-kolping-*`) are defined in `src/app/globals.css`. Light theme overrides are applied via `[data-theme='light']`. The toggle persists preference in `localStorage` and sets the `data-theme` attribute on `<html>`.

### Data conventions

- `timeline.json`: includes `header`, `date`, optional `image`, and `galleryHash` used to map show galleries
- `team.json`:
  - `current`, `former`, `tech` arrays
  - `roles` arrays align to `plays` order (null means no participation)
  - `jobs` on tech members displayed on team and person pages

### Gallery

- Thumbnails: `public/img/gallery_thumbs/<hash>/Bild_n.jpg`
- Full size: `public/img/gallery_full/<hash>/Bild_n.jpg`
- Metadata: `src/data/images.json` per show with `{ width, height, alt, index }`

### Calendar

Guests can download their ticket date as an ICS file for a calendar app.
The event time uses the venue's time zone.

### Build and release

- `pnpm run worker:verify` runs lint, unit tests, the production build and isolated Worker tests.
- `pnpm start` serves the built Worker with local bindings on port 3000.
- `pnpm preview` rebuilds and opens Wrangler's local preview.
- Workers Builds publishes verified commits on `main`. See [the runbook](docs/workers.md) for manual releases and rollback.

### License

Content (images, text) © Kolping-Open-Air-Theater Ramsen. Code licensed under MIT unless noted otherwise.
