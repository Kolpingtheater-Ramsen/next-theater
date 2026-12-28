// A quick rising chirp, with a soft attack and a little sparkle on each pulse.
function makeBeep(context: AudioContext) {
  const rate = context.sampleRate
  const buffer = context.createBuffer(1, Math.ceil(rate * 0.19), rate)
  const samples = buffer.getChannelData(0)
  function pulse(start: number, duration: number, frequency: number) {
    const offset = Math.round(start * rate)
    for (let i = 0; i < Math.floor(duration * rate); i++) {
      const t = i / rate
      const phase = 2 * Math.PI * frequency * t
      const envelope = Math.min(1, t / 0.004) * (1 - t / duration) ** 2
      samples[offset + i] += 0.32 * envelope * (Math.sin(phase) + 0.16 * Math.sin(2 * phase))
    }
  }
  pulse(0, 0.085, 960)
  pulse(0.06, 0.13, 1440)
  return buffer
}

// Keep audio on the admission page: the camera unmounts immediately after a read.
export function createScanBeep() {
  let context: AudioContext | undefined
  let buffer: AudioBuffer | undefined
  return {
    // Mobile browsers need this call during the tap that opens the scanner.
    prepare() {
      try {
        context ??= new AudioContext()
        if (context.state !== 'running') void context.resume().catch(() => {})
        buffer ??= makeBeep(context)
      } catch { /* Audio is optional, including on devices without Web Audio. */ }
    },
    play() {
      if (context?.state !== 'running' || !buffer) return
      try {
        const source = context.createBufferSource()
        source.buffer = buffer
        source.connect(context.destination)
        source.start()
      } catch { /* A missing audio output must never block ticket lookup. */ }
    },
    dispose() {
      void context?.close().catch(() => {})
      context = undefined
      buffer = undefined
    },
  }
}
