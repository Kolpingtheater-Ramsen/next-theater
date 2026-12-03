'use client'

import { useEffect, useId, useRef, useState } from 'react'
import { Html5Qrcode } from 'html5-qrcode'

function cameraMessage(error: unknown) {
  const text = error instanceof Error ? error.message : String(error)
  if (/NotAllowedError|Permission/.test(text)) return 'Kamerazugriff verweigert. Bitte erlaube ihn in den Browsereinstellungen.'
  if (text.includes('NotFoundError')) return 'Keine Kamera gefunden.'
  if (text.includes('NotReadableError')) return 'Die Kamera wird bereits verwendet.'
  return 'Die Kamera konnte nicht gestartet werden.'
}

// Reports the first QR code it reads; the parent unmounts it to stop the camera.
export default function TicketScanner({ onRead }: { onRead: (text: string) => void }) {
  const elementId = `qr-${useId().replace(/:/g, '')}`
  const [cameras, setCameras] = useState<string[]>([])
  const [camera, setCamera] = useState('')
  const [error, setError] = useState('')
  const report = useRef(onRead)
  const stopping = useRef<Promise<void>>(Promise.resolve())
  const active = useRef('')

  useEffect(() => { report.current = onRead }, [onRead])

  useEffect(() => {
    let cancelled = false
    let done = false
    let scanner: Html5Qrcode | null = null
    let started: Promise<unknown> = Promise.resolve()

    async function start() {
      await stopping.current
      try {
        let id = camera
        if (!id) {
          const devices = await Html5Qrcode.getCameras()
          if (!devices.length) throw new Error('NotFoundError')
          id = (devices.find(device => /back|rear|rück/i.test(device.label)) || devices[0]).id
          if (!cancelled) setCameras(devices.map(device => device.id))
        }
        if (cancelled) return
        active.current = id
        scanner = new Html5Qrcode(elementId)
        await scanner.start(id, { fps: 10, qrbox: { width: 230, height: 230 } }, text => {
          if (done || cancelled) return
          done = true
          report.current(text)
        }, () => {})
        if (!cancelled) setError('')
      } catch (reason) {
        if (!cancelled) setError(cameraMessage(reason))
      }
    }

    // Deferred so an immediately discarded effect never opens the camera twice.
    const timer = window.setTimeout(() => { started = start() }, 0)
    return () => {
      cancelled = true
      window.clearTimeout(timer)
      stopping.current = started.then(async () => {
        if (scanner?.isScanning) await scanner.stop()
      }).catch(() => {})
    }
  }, [camera, elementId])

  return (
    <div>
      <div id={elementId} className='admin-camera' />
      {error && <p role='alert' className='admin-error'>{error}</p>}
      {cameras.length > 1 && (
        <button type='button' className='admin-button admin-button-quiet'
          onClick={() => setCamera(cameras[(cameras.indexOf(active.current) + 1) % cameras.length])}>
          Kamera wechseln
        </button>
      )}
    </div>
  )
}
