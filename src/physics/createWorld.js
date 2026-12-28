import { World, Vec3, SAPBroadphase } from 'cannon-es'
export const FIXED_STEP = 1 / 120
export function createWorld() {
  const world = new World({ gravity: new Vec3(0, -9.82, 0) })
  world.broadphase = new SAPBroadphase(world)
  world.allowSleep = true
  return world
}
