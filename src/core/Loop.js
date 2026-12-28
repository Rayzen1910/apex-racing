export function startLoop(renderer, update) {
  let last = performance.now()
  renderer.setAnimationLoop((now) => {
    const dt = Math.max(0, Math.min((now - last) / 1000, 0.1)) // no jump after a hidden tab
    last = now
    update(dt)
  })
}
