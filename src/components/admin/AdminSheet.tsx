'use client'

import { useEffect, useId, useRef } from 'react'

// Native modal dialog: a bottom sheet on phones, a centred card on larger screens.
export default function AdminSheet({ title, onClose, children }: { title: string; onClose: () => void; children: React.ReactNode }) {
  const ref = useRef<HTMLDialogElement>(null)
  const titleId = useId()
  useEffect(() => {
    const dialog = ref.current
    if (dialog && !dialog.open) dialog.showModal()
    return () => dialog?.close()
  }, [])
  return (
    <dialog ref={ref} className='admin-sheet' aria-labelledby={titleId}
      onCancel={event => { event.preventDefault(); onClose() }}
      onClick={event => { if (event.target === event.currentTarget) onClose() }}>
      <div className='admin-sheet-body'>
        <div className='admin-sheet-head'>
          <h2 id={titleId}>{title}</h2>
          <button type='button' className='admin-button admin-button-quiet' onClick={onClose}>Schließen</button>
        </div>
        {children}
      </div>
    </dialog>
  )
}
