// Procedural Web Audio synthesizer (zero external audio files).
// Pure parameter-mapping helpers are exported for DOM-free unit testing.

const clamp = (v, min, max) => {
  const n = Number(v)
  if (!Number.isFinite(n)) return min
  return Math.min(max, Math.max(min, n))
}

export const clamp01 = (v) => clamp(v, 0, 1)

export function computeMasterGain(volume, muted) {
  if (muted) return 0
  return clamp01(volume)
}

export function mapEngineAudioParams(state = {}) {
  const idleRpm = Number.isFinite(state.idleRpm) && state.idleRpm > 0 ? state.idleRpm : 4000
  const maxRpm = Number.isFinite(state.maxRpm) && state.maxRpm > idleRpm ? state.maxRpm : 12500
  const rpm = clamp(state.rpm ?? idleRpm, idleRpm, maxRpm)
  const throttle = clamp01(state.throttle ?? 0)
  const brake = clamp01(state.brake ?? 0)
  const kmh = clamp(state.kmh ?? 0, 0, 400)
  const handbrake = state.handbrake ? 1 : 0

  const rpmNorm = (rpm - idleRpm) / (maxRpm - idleRpm)
  const engineFreq = clamp(72 + rpmNorm * 240, 60, 340)
  const engineHarmonicFreq = engineFreq * 1.99
  const engineGain = clamp(0.06 + throttle * 0.14 + rpmNorm * 0.08, 0, 0.28)
  const engineFilterFreq = clamp(280 + rpmNorm * 1400 + throttle * 900, 220, 2800)

  const speedNorm = clamp01(kmh / 180)
  const scrubDemand = Math.max(brake * 0.9, handbrake * 1.0)
  const scrubGain = clamp(scrubDemand * speedNorm * 0.14, 0, 0.14)
  const scrubFilterFreq = clamp(900 + speedNorm * 1600, 600, 2800)

  const redlineStart = 0.88
  const redlineRatio = rpmNorm <= redlineStart ? 0 : clamp01((rpmNorm - redlineStart) / (1 - redlineStart))

  return {
    rpmNorm,
    engineFreq,
    engineHarmonicFreq,
    engineGain,
    engineFilterFreq,
    scrubGain,
    scrubFilterFreq,
    redlineRatio,
  }
}

export function computeCollisionAudioParams(impactSpeed, minSpeed = 2.0) {
  const speed = Number(impactSpeed)
  if (!Number.isFinite(speed) || speed < minSpeed) {
    return { shouldPlay: false, gain: 0, freq: 90, intensity: 0 }
  }
  const intensity = clamp01((speed - minSpeed) / 18)
  return {
    shouldPlay: true,
    gain: clamp(0.08 + intensity * 0.34, 0.08, 0.42),
    freq: clamp(130 - intensity * 45, 70, 140),
    intensity,
  }
}

export function createCollisionDebouncer({ cooldownMs = 180, minSpeed = 2.0 } = {}) {
  let lastTriggerMs = -Infinity
  return {
    shouldTrigger(nowMs, impactSpeed) {
      const t = Number(nowMs)
      const s = Number(impactSpeed)
      if (!Number.isFinite(t) || !Number.isFinite(s) || s < minSpeed) return false
      if (t - lastTriggerMs < cooldownMs) return false
      lastTriggerMs = t
      return true
    },
    reset() {
      lastTriggerMs = -Infinity
    },
  }
}

export function createEngineAudio({
  AudioContextClass = typeof window !== 'undefined' ? (window.AudioContext || window.webkitAudioContext) : null,
  getSettings = () => ({ masterVolume: 0.7, audioMuted: false }),
  target = typeof window !== 'undefined' ? window : null,
  nowFn = () => (typeof performance !== 'undefined' ? performance.now() : Date.now()),
} = {}) {
  let ctx = null
  let masterGain = null
  let engOscA = null
  let engOscB = null
  let engFilter = null
  let engGain = null
  let scrubSrc = null
  let scrubFilter = null
  let scrubGain = null
  let noiseBuffer = null
  let disposed = false
  let initialized = false
  let lastMaster = -1
  const debouncer = createCollisionDebouncer({ cooldownMs: 180, minSpeed: 2.0 })

  const createNoiseBuffer = (audioCtx) => {
    const length = Math.floor(audioCtx.sampleRate * 0.6)
    const buffer = audioCtx.createBuffer(1, length, audioCtx.sampleRate)
    const data = buffer.getChannelData(0)
    for (let i = 0; i < length; i++) data[i] = Math.random() * 2 - 1
    return buffer
  }

  const ensureNodes = () => {
    if (disposed || initialized || !AudioContextClass) return false
    try {
      ctx = new AudioContextClass()
      masterGain = ctx.createGain()
      const s = getSettings()
      const mg = computeMasterGain(s?.masterVolume ?? 0.7, Boolean(s?.audioMuted))
      masterGain.gain.setValueAtTime(mg, ctx.currentTime)
      lastMaster = mg
      masterGain.connect(ctx.destination)

      engFilter = ctx.createBiquadFilter()
      engFilter.type = 'lowpass'
      engFilter.frequency.setValueAtTime(420, ctx.currentTime)
      engFilter.Q.setValueAtTime(1.5, ctx.currentTime)

      engGain = ctx.createGain()
      engGain.gain.setValueAtTime(0, ctx.currentTime)

      engOscA = ctx.createOscillator()
      engOscA.type = 'sawtooth'
      engOscA.frequency.setValueAtTime(75, ctx.currentTime)

      engOscB = ctx.createOscillator()
      engOscB.type = 'triangle'
      engOscB.frequency.setValueAtTime(150, ctx.currentTime)

      engOscA.connect(engFilter)
      engOscB.connect(engFilter)
      engFilter.connect(engGain)
      engGain.connect(masterGain)
      engOscA.start()
      engOscB.start()

      noiseBuffer = createNoiseBuffer(ctx)
      scrubFilter = ctx.createBiquadFilter()
      scrubFilter.type = 'bandpass'
      scrubFilter.frequency.setValueAtTime(1200, ctx.currentTime)
      scrubFilter.Q.setValueAtTime(1.2, ctx.currentTime)

      scrubGain = ctx.createGain()
      scrubGain.gain.setValueAtTime(0, ctx.currentTime)

      scrubSrc = ctx.createBufferSource()
      scrubSrc.buffer = noiseBuffer
      scrubSrc.loop = true
      scrubSrc.connect(scrubFilter)
      scrubFilter.connect(scrubGain)
      scrubGain.connect(masterGain)
      scrubSrc.start()

      initialized = true
      return true
    } catch {
      ctx = null
      initialized = false
      return false
    }
  }

  const unlock = () => {
    if (disposed) return false
    if (!initialized && !ensureNodes()) return false
    if (ctx && ctx.state === 'suspended') {
      try {
        const res = ctx.resume()
        if (res && typeof res.catch === 'function') res.catch(() => {})
      } catch {
        // Ignore resume errors before user gesture
      }
    }
    return Boolean(ctx)
  }

  const applyMaster = (volume, muted) => {
    if (!ctx || !masterGain) return
    const next = computeMasterGain(volume, muted)
    if (Math.abs(next - lastMaster) > 0.001) {
      lastMaster = next
      masterGain.gain.setTargetAtTime(next, ctx.currentTime, 0.02)
    }
  }

  const playTone = (freqStart, freqEnd, durationSec, gainPeak, type = 'triangle', delaySec = 0) => {
    if (!ctx || !masterGain || ctx.state !== 'running') return
    const t0 = ctx.currentTime + delaySec
    const osc = ctx.createOscillator()
    const g = ctx.createGain()
    osc.type = type
    osc.frequency.setValueAtTime(freqStart, t0)
    if (freqEnd !== freqStart) {
      osc.frequency.exponentialRampToValueAtTime(Math.max(20, freqEnd), t0 + durationSec)
    }
    g.gain.setValueAtTime(0.0001, t0)
    g.gain.linearRampToValueAtTime(gainPeak, t0 + 0.012)
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + durationSec)
    osc.connect(g)
    g.connect(masterGain)
    osc.start(t0)
    osc.stop(t0 + durationSec + 0.02)
  }

  const silence = () => {
    if (!ctx || !engGain || !scrubGain) return
    const now = ctx.currentTime
    engGain.gain.setTargetAtTime(0, now, 0.025)
    scrubGain.gain.setTargetAtTime(0, now, 0.02)
  }

  const onGesture = () => {
    unlock()
    if (ctx && ctx.state === 'running') {
      for (const evt of gestureEvents) target?.removeEventListener?.(evt, onGesture)
    }
  }
  const gestureEvents = ['pointerdown', 'keydown', 'touchstart']
  if (target?.addEventListener) {
    for (const evt of gestureEvents) target.addEventListener(evt, onGesture, { passive: true })
  }

  return {
    get ready() { return initialized && Boolean(ctx) },
    unlock,
    silence,
    resetDebounce() { debouncer.reset() },
    applySettings(settings = getSettings()) {
      applyMaster(settings?.masterVolume ?? 0.7, Boolean(settings?.audioMuted))
    },
    update(carState, { active = true, slipstream = 0, overtake = false } = {}) {
      if (!ctx || !initialized) return
      const s = getSettings()
      const mg = computeMasterGain(s?.masterVolume ?? 0.7, Boolean(s?.audioMuted))
      applyMaster(s?.masterVolume ?? 0.7, Boolean(s?.audioMuted))
      if (!active || mg <= 0 || ctx.state !== 'running') {
        silence()
        return
      }
      const p = mapEngineAudioParams(carState)
      const draftLift = slipstream > 0 ? clamp01(slipstream) * 280 : 0
      const ovPitch = overtake ? 1.07 : 1.0
      const ovGain = overtake ? 0.03 : 0
      const now = ctx.currentTime
      engOscA.frequency.setTargetAtTime(p.engineFreq * ovPitch, now, 0.03)
      engOscB.frequency.setTargetAtTime(p.engineHarmonicFreq * ovPitch, now, 0.03)
      engFilter.frequency.setTargetAtTime(clamp(p.engineFilterFreq + draftLift + (overtake ? 380 : 0), 220, 3200), now, 0.04)
      engGain.gain.setTargetAtTime(clamp(p.engineGain + ovGain, 0, 0.30), now, 0.04)
      scrubFilter.frequency.setTargetAtTime(p.scrubFilterFreq, now, 0.04)
      scrubGain.gain.setTargetAtTime(p.scrubGain, now, 0.04)
    },
    playCountdownBeep(step) {
      if (!ctx || !initialized) return
      const s = getSettings()
      if (computeMasterGain(s?.masterVolume ?? 0.7, Boolean(s?.audioMuted)) <= 0) return
      if (step === 'GO') {
        playTone(880, 988, 0.34, 0.24, 'triangle')
      } else if (step === '3' || step === '2' || step === '1') {
        playTone(440, 420, 0.16, 0.18, 'sine')
      }
    },
    playLapComplete(valid = true) {
      if (!ctx || !initialized) return
      const s = getSettings()
      if (computeMasterGain(s?.masterVolume ?? 0.7, Boolean(s?.audioMuted)) <= 0) return
      if (valid) {
        playTone(587.33, 587.33, 0.11, 0.16, 'triangle', 0)
        playTone(880, 880, 0.24, 0.18, 'triangle', 0.1)
      } else {
        playTone(220, 175, 0.22, 0.14, 'sawtooth', 0)
      }
    },
    playFinishCue() {
      if (!ctx || !initialized) return
      const s = getSettings()
      if (computeMasterGain(s?.masterVolume ?? 0.7, Boolean(s?.audioMuted)) <= 0) return
      playTone(523.25, 523.25, 0.14, 0.18, 'triangle', 0)
      playTone(659.25, 659.25, 0.14, 0.18, 'triangle', 0.12)
      playTone(783.99, 1046.5, 0.38, 0.22, 'triangle', 0.24)
    },
    playCollision(impactSpeed, nowMs = nowFn()) {
      const params = computeCollisionAudioParams(impactSpeed)
      if (!params.shouldPlay) return false
      if (!debouncer.shouldTrigger(nowMs, impactSpeed)) return false
      if (!ctx || !initialized || ctx.state !== 'running') return params.intensity
      const s = getSettings()
      if (computeMasterGain(s?.masterVolume ?? 0.7, Boolean(s?.audioMuted)) <= 0) return params.intensity
      playTone(params.freq, 38, 0.16, params.gain, 'triangle')
      if (noiseBuffer) {
        const t0 = ctx.currentTime
        const src = ctx.createBufferSource()
        const f = ctx.createBiquadFilter()
        const g = ctx.createGain()
        src.buffer = noiseBuffer
        f.type = 'lowpass'
        f.frequency.setValueAtTime(520 + params.intensity * 680, t0)
        g.gain.setValueAtTime(params.gain * 0.65, t0)
        g.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.12)
        src.connect(f)
        f.connect(g)
        g.connect(masterGain)
        src.start(t0)
        src.stop(t0 + 0.14)
      }
      return params.intensity
    },
    playExplosion(intensity = 1) {
      if (!ctx || !initialized || ctx.state !== 'running') return false
      const s = getSettings()
      if (computeMasterGain(s?.masterVolume ?? 0.7, Boolean(s?.audioMuted)) <= 0) return false
      const k = clamp(intensity, 0.25, 1.0)
      playTone(112, 26, 0.58, clamp(0.32 * k, 0.08, 0.36), 'sawtooth')
      playTone(68, 22, 0.72, clamp(0.36 * k, 0.1, 0.42), 'sine')
      if (noiseBuffer) {
        const t0 = ctx.currentTime
        const src = ctx.createBufferSource()
        const f = ctx.createBiquadFilter()
        const g = ctx.createGain()
        src.buffer = noiseBuffer
        f.type = 'lowpass'
        f.frequency.setValueAtTime(680, t0)
        f.frequency.exponentialRampToValueAtTime(110, t0 + 0.56)
        g.gain.setValueAtTime(clamp(0.30 * k, 0.08, 0.32), t0)
        g.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.58)
        src.connect(f)
        f.connect(g)
        g.connect(masterGain)
        src.start(t0)
        src.stop(t0 + 0.6)
      }
      return true
    },
    dispose() {
      if (disposed) return
      disposed = true
      if (target?.removeEventListener) {
        for (const evt of gestureEvents) target.removeEventListener(evt, onGesture)
      }
      for (const node of [engOscA, engOscB, scrubSrc]) {
        try { node?.stop?.() } catch {}
        try { node?.disconnect?.() } catch {}
      }
      for (const node of [engFilter, engGain, scrubFilter, scrubGain, masterGain]) {
        try { node?.disconnect?.() } catch {}
      }
      try {
        const res = ctx?.close?.()
        if (res && typeof res.catch === 'function') res.catch(() => {})
      } catch {}
      ctx = null
      initialized = false
      masterGain = null
      engOscA = null
      engOscB = null
      engFilter = null
      engGain = null
      scrubSrc = null
      scrubFilter = null
      scrubGain = null
      noiseBuffer = null
    },
  }
}
