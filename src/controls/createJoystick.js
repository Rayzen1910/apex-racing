import nipplejs from 'nipplejs'
export function createJoystick(zone, onX) {
  const stick = nipplejs.create({ zone, mode: 'dynamic', size: 120, lockX: true, maxNumberOfNipples: 1 })
  stick.on('move', (evt) => onX(evt.data.vector.x))
  stick.on('end', () => onX(0))
  return stick
}
