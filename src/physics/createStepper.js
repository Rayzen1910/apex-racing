// Fixed-step accumulator: identical physics at any display rate.
export function createStepper(step, fn, maxSteps = 12) {
  let acc = 0
  return (dt) => {
    acc += dt
    let n = 0
    while (acc >= step - 1e-9 && n < maxSteps) { fn(step); acc -= step; n++ }
    if (n === maxSteps) acc = 0
    return Math.max(0, acc / step) // interpolation alpha
  }
}
