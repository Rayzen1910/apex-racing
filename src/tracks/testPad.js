// Physics for the flat test pad. Boxes, not planes (cannon ray quirk).
import { Body, Box, Vec3, Material, ContactMaterial } from 'cannon-es'
export const PAD = { halfX: 100, halfZ: 500 }

export function createPadPhysics(world) {
  const material = new Material('barrier')
  world.defaultContactMaterial.friction = 0.15
  world.defaultContactMaterial.restitution = 0.1
  const add = (hx, hy, hz, x, y, z) => {
    const b = new Body({ mass: 0, material, shape: new Box(new Vec3(hx, hy, hz)) })
    b.position.set(x, y, z)
    b.updateAABB()
    world.addBody(b)
    return { half: [hx, hy, hz], pos: [x, y, z] }
  }
  const { halfX: X, halfZ: Z } = PAD
  add(X, 1, Z, 0, -1, 0)
  return [add(1, 0.8, Z, X, 0.8, 0), add(1, 0.8, Z, -X, 0.8, 0), add(X, 0.8, 1, 0, 0.8, Z), add(X, 0.8, 1, 0, 0.8, -Z)]
}
