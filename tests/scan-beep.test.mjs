import test from 'node:test'
import assert from 'node:assert/strict'
import { createRequire } from 'node:module'

const require = createRequire(import.meta.url)
const { build } = require(require.resolve('esbuild', { paths: [require.resolve('wrangler')] }))
const compiled = await build({ entryPoints: ['src/lib/scan-beep.ts'], bundle: true, write: false, format: 'esm', platform: 'neutral' })
const { createScanBeep } = await import(`data:text/javascript;base64,${Buffer.from(compiled.outputFiles[0].text).toString('base64')}`)

test('opening the scanner is silent and repeated reads reuse one short sound', t => {
  const starts = []
  let contexts = 0
  let closed = 0
  t.after(() => { delete globalThis.AudioContext })
  globalThis.AudioContext = class {
    state = 'running'
    sampleRate = 48000
    constructor() { contexts++ }
    createBuffer(channels, length) {
      const samples = new Float32Array(length)
      return { samples, getChannelData: () => samples }
    }
    createBufferSource() {
      return { connect() {}, start() { starts.push(this) } }
    }
    async close() { closed++ }
  }
  const beep = createScanBeep()
  assert.equal(contexts, 0)
  beep.prepare()
  assert.equal(starts.length, 0)
  beep.play()
  beep.prepare()
  beep.play()
  assert.equal(contexts, 1)
  assert.equal(starts.length, 2)
  assert.notEqual(starts[0], starts[1])
  assert.equal(starts[0].buffer, starts[1].buffer)
  const { samples } = starts[0].buffer
  assert.equal(samples.length, 48000 * 0.19)
  assert.equal(samples[0], 0)
  assert.ok(Math.abs(samples.at(-1)) < 0.001)
  for (const pulse of [samples.slice(0, 2880), samples.slice(2880)]) {
    const peak = Math.max(...pulse.map(Math.abs))
    assert.ok(peak > 0.2 && peak < 1)
  }
  beep.dispose()
  beep.play()
  assert.equal(closed, 1)
  assert.equal(starts.length, 2)
})

test('missing or blocked audio never interrupts a scan or queues a late beep', async t => {
  const beep = createScanBeep()
  beep.prepare()
  beep.play()
  let resumes = 0
  let sources = 0
  t.after(() => { delete globalThis.AudioContext })
  globalThis.AudioContext = class {
    state = 'suspended'
    sampleRate = 44100
    async resume() { resumes++; throw new Error('blocked') }
    createBuffer(channels, length) { return { getChannelData: () => new Float32Array(length) } }
    createBufferSource() { sources++ }
    async close() {}
  }
  beep.prepare()
  await Promise.resolve()
  beep.play()
  assert.equal(resumes, 1)
  assert.equal(sources, 0)
  beep.dispose()
})
