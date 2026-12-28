'use client'

import { useRef } from 'react'
import { QRCodeCanvas, QRCodeSVG } from 'qrcode.react'

export default function TicketQr({ value }: { value: string }) {
  const dialog = useRef<HTMLDialogElement>(null)
  // Paint both colours into one bitmap so a mail browser's dark theme cannot
  // recolour individual SVG paths. Keep a vector copy for paper tickets.
  const qr = { value, level: 'M', marginSize: 4, fgColor: '#000000', bgColor: '#ffffff' } as const
  const code = <QRCodeCanvas {...qr} size={444} style={{ width: '100%', height: 'auto' }} aria-label='QR-Code für den Einlass' />
  return <>
    <button type='button' className='ticket-qr ticket-no-print' aria-haspopup='dialog'
      onClick={() => dialog.current?.showModal()}>
      {code}
      <span>QR-Code vergrößern</span>
    </button>
    <div className='ticket-qr-print'><QRCodeSVG {...qr} size={185} title='QR-Code für den Einlass' /></div>
    <dialog ref={dialog} className='ticket-qr-dialog ticket-no-print' aria-label='QR-Code für den Einlass'
      onClick={event => { if (event.target === event.currentTarget) dialog.current?.close() }}>
      {code}
      <p>Zum Scannen die Bildschirmhelligkeit erhöhen.</p>
      <button type='button' className='ticket-button' onClick={() => dialog.current?.close()}>Schließen</button>
    </dialog>
  </>
}
