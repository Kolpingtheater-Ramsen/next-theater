import test from 'node:test'
import assert from 'node:assert/strict'
import { createRequire } from 'node:module'
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { QRCodeSVG } from 'qrcode.react'
import sharp from 'sharp'

const require = createRequire(import.meta.url)
const { build } = require(require.resolve('esbuild', { paths: [require.resolve('wrangler')] }))
const compiled = await build({ entryPoints: ['src/lib/qr-contrast.ts'], bundle: true, write: false, format: 'esm', platform: 'neutral' })
const { boostQrContrast } = await import(`data:text/javascript;base64,${Buffer.from(compiled.outputFiles[0].text).toString('base64')}`)
const { ZXingHtml5QrcodeDecoder } = require('html5-qrcode/cjs/zxing-html5-qrcode-decoder')
const { Html5QrcodeSupportedFormats, BaseLoggger } = require('html5-qrcode/cjs/core')
const decoder = new ZXingHtml5QrcodeDecoder([Html5QrcodeSupportedFormats.QR_CODE], false, new BaseLoggger(false))
const value = 'KTR1:12345678-1234-1234-abcd-000000000000'

function decode(frame) {
  return decoder.decodeAsync({ ...frame, getContext: () => ({ getImageData: () => frame }) })
}

for (const [ink, paper] of [[225, 242], [45, 59]]) {
  test(`recover the exact ticket from grey modules (${ink} on ${paper}) under uneven light`, async () => {
    const svg = renderToStaticMarkup(createElement(QRCodeSVG, { value, size: 296, marginSize: 4, level: 'M' }))
    const pixels = await sharp(Buffer.from(svg)).blur(0.7).ensureAlpha().raw().toBuffer()
    const frame = { width: 384, height: 384, data: new Uint8ClampedArray(384 * 384 * 4) }
    for (let y = 0; y < 384; y++) {
      for (let x = 0; x < 384; x++) {
        const i = (y * 384 + x) * 4
        const onScreen = x >= 44 && x < 340 && y >= 44 && y < 340
        const light = onScreen ? pixels[((y - 44) * 296 + x - 44) * 4] / 255 : 1
        const gray = ink + (paper - ink) * light - x / 16
        frame.data.set([gray, gray, gray, 255], i)
      }
    }
    await assert.rejects(decode(frame))
    boostQrContrast(frame)
    assert.equal((await decode(frame)).text, value)
  })
}

test('a blank frame cannot become a ticket', async () => {
  const frame = { width: 120, height: 80, data: new Uint8ClampedArray(120 * 80 * 4).fill(170) }
  boostQrContrast(frame)
  await assert.rejects(decode(frame))
})
