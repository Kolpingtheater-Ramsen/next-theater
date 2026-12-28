'use client'

import { useEffect, useId, useRef, useState } from 'react'
import { Html5Qrcode, Html5QrcodeSupportedFormats } from 'html5-qrcode'
import { BaseLoggger } from 'html5-qrcode/esm/core'
import { ZXingHtml5QrcodeDecoder } from 'html5-qrcode/esm/zxing-html5-qrcode-decoder'
import { boostQrContrast } from '@/lib/qr-contrast'

const formats = [Html5QrcodeSupportedFormats.QR_CODE]

// Reuse the scanner's bundled decoder on a local copy of a missed frame.
// The camera preview and the ordinary scan path stay untouched.
function contrastReader(elementId: string, onRead: (text: string) => void) {
  let nextAttempt = performance.now() + 350
  const decoder = new ZXingHtml5QrcodeDecoder(formats, false, new BaseLoggger(false))
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = 384
  const context = canvas.getContext('2d', { willReadFrequently: true })
  return () => {
    if (!context || performance.now() < nextAttempt) return
    nextAttempt = performance.now() + 350
    const video = document.getElementById(elementId)?.querySelector('video')
    if (!video || video.readyState < 2) return
    const { videoWidth: w, videoHeight: h } = video
    const side = Math.min(w, h)
    if (!side) return
    try {
      context.drawImage(video, (w - side) / 2, (h - side) / 2, side, side, 0, 0, canvas.width, canvas.height)
      const frame = context.getImageData(0, 0, canvas.width, canvas.height)
      boostQrContrast(frame)
      context.putImageData(frame, 0, 0)
      void decoder.decodeAsync(canvas).then(result => onRead(result.text), () => {})
    } catch { /* The camera can stop or switch while reading a frame. */ }
  }
}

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
        scanner = new Html5Qrcode(elementId, { formatsToSupport: formats, verbose: false })
        function read(text: string) {
          if (done || cancelled) return
          done = true
          report.current(text)
        }
        const retry = contrastReader(elementId, read)
        const qrbox = (width: number, height: number) => {
          const size = Math.floor(Math.min(width, height) * 0.84)
          return { width: size, height: size }
        }
        await scanner.start(id, { fps: 10, qrbox }, read, () => {
          if (!done && !cancelled) retry()
        })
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
