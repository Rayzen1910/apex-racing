// Test-pad speed measurements
export function createTelemetry() {
  let t = 0, running = false
  const m = { zeroTo100: null, top: 0 }
  return {
    values: m,
    step(state, dt) {
      m.top = Math.max(m.top, state.kmh)
      if (state.kmh < 1) { t = 0; running = true }
      else if (running) {
        t += dt
        if (state.kmh >= 100) { m.zeroTo100 = t; running = false }
      }
    },
  }
}
