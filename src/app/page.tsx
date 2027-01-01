import type { Metadata } from 'next'
import Link from 'next/link'
import FeaturedProductions from '@/components/FeaturedProductions'
import Marquee from '@/components/Marquee'
import Image from '@/components/ProgressiveImage'
import teamData from '@/data/team.json'
import timeline from '@/data/timeline.json'
import styles from './page.module.css'

const title = 'Danke fürs Kommen! | Kolpingtheater Ramsen'
const description =
  'Vier Vorstellungen von „Romeo & Julia“ im Pfarrheim in Ramsen. Die Theatergruppe bedankt sich bei ihrem Publikum und allen, die hinter den Kulissen mitgeholfen haben.'
const images = ['/img/banners/romeo-und-julia-2026-poster-wallet.png']

export const metadata: Metadata = {
  title,
  description,
  alternates: { canonical: '/' },
  openGraph: { type: 'website', title, description, images },
  twitter: { card: 'summary_large_image', title, description, images },
}

export default function Home() {
  const marqueeItems = teamData.plays.map((p) => ({
    date: String(p.year),
    title: p.play,
    marjor: p.location === 'Open-Air-Bühne',
  }))

  const featuredItems = teamData.plays
    .filter((p) => p.gallery)
    .reverse()
    .slice(0, 6)
    .map((p) => {
      const entry = timeline.find(
        (t) => 'galleryHash' in t && t.galleryHash === p.slug,
      )
      return {
        title: p.play,
        image: `/img/banners/${p.slug}.jpg`,
        href: `/gallery/${p.slug}`,
        year: p.year,
        location: p.location,
        dominantColor:
          entry && 'dominantColor' in entry ? entry.dominantColor : '#0a0a0a',
      }
    })

  return (
    <div className='-mx-4 -my-8' data-home-state='post-show' data-booking-state='closed'>
      <section className={styles.stage} aria-labelledby='thanks'>
        <div className={styles.scene}>
          <Image
            src='/img/romeo-und-julia-2026-poster.jpg'
            alt='Romeo und Julia im violetten Bühnenlicht unter fallenden Blütenblättern'
            fill
            priority
            sizes='(max-width: 760px) 100vw, 820px'
            className='object-cover object-[center_13%]'
          />
        </div>
        <div className={styles.note}>
          <p className={styles.play}>Romeo &amp; Julia · Ein Minidrama</p>
          <h1 id='thanks' className='font-display'>
            Danke <em>fürs Kommen!</em>
          </h1>
          <p className={styles.message}>
            Am 27. und 28. Dezember 2026 wurde das Pfarrheim in Ramsen viermal
            zu Verona. Schön, dass ihr mitgefiebert habt!
          </p>
          <p className={styles.message}>
            Ein besonderes Dankeschön an alle, die hinter den Kulissen
            mit angepackt haben.
          </p>
          <Link href='/team' className={styles.signature}>
            <svg width='22' height='22' viewBox='0 0 24 24' fill='none' stroke='currentColor' strokeWidth='1.6' aria-hidden>
              <path d='M12 21C9 18 2 13.5 2 8a5.5 5.5 0 0 1 10-3 5.5 5.5 0 0 1 10 3c0 5.5-7 10-10 13Z' />
            </svg>
            Eure Theatergruppe
          </Link>
        </div>
      </section>

      {/* ══════ MARQUEE · Repertoire ══════ */}
      <section className='border-y border-site-700'>
        <Marquee items={marqueeItems} />
      </section>

      {/* ══════ PRODUCTIONS · Einblicke ══════ */}
      <section
        className='relative bg-site-900'
        aria-labelledby='productions-heading'
      >
        <div className='relative mx-auto max-w-7xl px-4 sm:px-8 pt-16 sm:pt-24 pb-16 sm:pb-20'>
          <div className='flex flex-col lg:flex-row lg:items-end lg:justify-between gap-4 mb-10 sm:mb-14'>
            <div>
              <div className='font-mono text-[10px] sm:text-xs uppercase tracking-[0.4em] text-kolping-400 mb-4'>
                Einblicke
              </div>
              <h2
                id='productions-heading'
                className='font-display text-4xl sm:text-5xl md:text-6xl font-black uppercase tracking-tight text-site-50 leading-[0.9]'
              >
                Vergangene <span className='italic text-kolping-400'>Stücke.</span>
              </h2>
              <div className='hairline-gold w-24 mt-5' />
              <p className='mt-4 text-site-100/80 text-sm sm:text-base max-w-xl leading-relaxed'>
                Fotos aus unseren Stücken auf der Kolpingwiese und im Pfarrheim.
              </p>
            </div>
            <Link
              href='/gallery'
              className='group inline-flex shrink-0 items-center gap-2 font-mono text-[11px] uppercase tracking-[0.3em] text-site-100 hover:text-kolping-400 transition-colors'
            >
              Alle Galerien
              <span className='transition-transform group-hover:translate-x-1'>→</span>
            </Link>
          </div>

          <FeaturedProductions items={featuredItems} />
        </div>
      </section>

      {/* ══════ AWARD · Trust signal ══════ */}
      <section className='relative bg-site-950 border-t border-site-700'>
        <div className='mx-auto max-w-7xl px-4 sm:px-8 py-12 sm:py-16'>
          <div className='grid md:grid-cols-[auto_1fr_auto] gap-6 sm:gap-8 items-center'>
            <div className='relative w-28 h-28 sm:w-36 sm:h-36 shrink-0 overflow-hidden rounded-sm border border-kolping-500/30 bg-site-900'>
              <Image
                src='/img/award-rlp-2026.jpg'
                alt='Jugend-Engagement-Preis RLP 2026'
                fill
                sizes='(min-width: 640px) 144px, 112px'
                className='object-cover object-top'
              />
              <div className='absolute inset-0 bg-gradient-to-t from-site-950/40 to-transparent' />
            </div>

            <div className='min-w-0'>
              <div className='font-mono text-[10px] uppercase tracking-[0.4em] text-kolping-400 mb-2 flex items-center gap-2'>
                <svg className='w-3 h-3' fill='currentColor' viewBox='0 0 24 24' aria-hidden>
                  <path d='M11.049 2.927c.3-.921 1.603-.921 1.902 0l1.519 4.674a1 1 0 00.95.69h4.915c.969 0 1.371 1.24.588 1.81l-3.976 2.888a1 1 0 00-.363 1.118l1.518 4.674c.3.922-.755 1.688-1.538 1.118l-3.976-2.888a1 1 0 00-1.176 0l-3.976 2.888c-.783.57-1.838-.197-1.538-1.118l1.518-4.674a1 1 0 00-.363-1.118l-3.976-2.888c-.784-.57-.38-1.81.588-1.81h4.914a1 1 0 00.951-.69l1.519-4.674z' />
                </svg>
                Ausgezeichnet · Februar 2026
              </div>
              <h3 className='font-display text-xl sm:text-2xl md:text-3xl uppercase tracking-tight text-site-50 leading-tight'>
                Jugend-Engagement-Preis <span className='italic text-kolping-400'>Rheinland-Pfalz</span>
              </h3>
              <p className='mt-2 text-sm text-site-100/80 leading-relaxed max-w-xl'>
                Geehrt durch Ministerpräsident Alexander Schweitzer in der
                Staatskanzlei Mainz.
              </p>
            </div>

            <Link
              href='/about'
              className='inline-flex items-center gap-2 rounded-sm border border-site-700 bg-site-900 px-5 py-2.5 font-mono text-[11px] uppercase tracking-[0.3em] text-site-100 hover:border-kolping-400/60 hover:text-kolping-400 transition-all self-start sm:self-center'
            >
              Mehr lesen →
            </Link>
          </div>
        </div>
      </section>

      <section className='border-t border-site-700 bg-site-900 px-4 py-12 sm:px-8 sm:py-16'>
        <div className='mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-6'>
          <div>
            <h2 className='font-display text-2xl font-bold sm:text-3xl'>Bis zum nächsten Mal!</h2>
            <p className='mt-2 text-site-100/85'>
              Mehr aus dem Theater findet ihr auf Instagram und YouTube.
            </p>
          </div>
          <div className='flex flex-wrap gap-x-6 gap-y-4 text-sm font-semibold text-kolping-400'>
            <a href='https://www.instagram.com/kolpingtheater_ramsen/' className='hover:underline'>
              Instagram <span aria-hidden>↗</span>
            </a>
            <a href='https://www.youtube.com/@kolpingtheaterramsen' className='hover:underline'>
              YouTube <span aria-hidden>↗</span>
            </a>
            <Link href='/contact' className='hover:underline'>Kontakt &amp; Anfahrt</Link>
          </div>
        </div>
      </section>
    </div>
  )
}
