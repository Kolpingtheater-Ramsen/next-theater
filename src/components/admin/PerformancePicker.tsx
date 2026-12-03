'use client'

import { useEffect, useRef } from 'react'
import type { Play } from '@/types/database'
import { performanceColor } from '@/lib/admin-guests'

type PickerPlay = Pick<Play, 'id' | 'date' | 'time'>
type Props<T extends PickerPlay> = {
  plays: T[]
  selected: string
  onSelect: (id: string) => void
  detail: (play: T) => string
  allDetail?: string
}

const day = new Intl.DateTimeFormat('de-DE', { timeZone: 'UTC', weekday: 'short', day: '2-digit', month: '2-digit' })

export default function PerformancePicker<T extends PickerPlay>({ plays, selected, onSelect, detail, allDetail }: Props<T>) {
  const box = useRef<HTMLDivElement>(null)
  // On a phone the preselected performance may be outside the visible part of the row.
  useEffect(() => {
    const chip = box.current?.querySelector<HTMLElement>('[aria-pressed="true"]')
    if (box.current && chip) box.current.scrollLeft = chip.offsetLeft - (box.current.clientWidth - chip.offsetWidth) / 2
  }, [selected, plays.length])

  return (
    <div ref={box} className='admin-performances' role='group' aria-label='Vorstellung wählen'>
      {allDetail !== undefined && (
        <button type='button' aria-pressed={selected === 'all'} onClick={() => onSelect('all')}>
          <span>Gesamt</span><strong>Alle</strong><small>{allDetail}</small>
        </button>
      )}
      {plays.map(play => (
        <button key={play.id} type='button' aria-pressed={selected === play.id} onClick={() => onSelect(play.id)}
          style={{ '--c': performanceColor(plays, play.id) } as React.CSSProperties}>
          <span>{day.format(new Date(`${play.date}T12:00:00Z`))}</span>
          <strong>{play.time}</strong>
          <small>{detail(play)}</small>
        </button>
      ))}
    </div>
  )
}
