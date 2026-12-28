// Phones/tablets: the PRIMARY pointer is coarse, so show touch controls at once.
// Touchscreen laptops: the primary pointer is fine, so keep the keyboard layout until
// the screen is actually touched; a driving key switches back.
const DRIVE = /^(Arrow(Up|Down|Left|Right)|Key[WASDR]|Space)$/

export function createTouchMode({ target, matches, onShow, onHide }) {
  const mobile = matches('(pointer: coarse)')
  const abort = new AbortController(), { signal } = abort
  let shown = false
  const set = (next) => {
    if (next === shown) return
    shown = next
    next ? onShow() : onHide()
  }
  target.addEventListener('pointerdown', (e) => { if (e.pointerType === 'touch') set(true) }, { signal, capture: true })
  target.addEventListener('keydown', (e) => { if (!mobile && DRIVE.test(e.code)) set(false) }, { signal })
  if (mobile) set(true)
  return { mobile, get shown() { return shown }, destroy() { abort.abort() } }
}
