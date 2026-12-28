// Primitive Box barrier & ground physics for the closed-loop circuit.
// Avoids Trimesh wall collision against box chassis for rock-solid 120 Hz stability.
import { Body, Box, Vec3, Material, Quaternion } from 'cannon-es'

export function createCircuitPhysics(world, circuit) {
  const material = new Material('circuitBarrier')
  // Tuned for clean glancing slides instead of snagging or wild bounce
  world.defaultContactMaterial.friction = 0.12
  world.defaultContactMaterial.restitution = 0.12

  const { bounds, segments } = circuit

  // Wide flat ground Box slab covering the entire circuit + runoff
  const ground = new Body({
    mass: 0,
    material,
    shape: new Box(new Vec3(bounds.halfX + 60, 1, bounds.halfZ + 60)),
  })
  ground.position.set(bounds.centerX, -1, bounds.centerZ)
  ground.updateAABB()
  world.addBody(ground)

  const up = new Vec3(0, 1, 0)
  const barriers = []
  for (let i = 0; i < segments.length; i++) {
    const seg = segments[i]
    const body = new Body({
      mass: 0,
      material,
      shape: new Box(new Vec3(seg.halfX, seg.halfY, seg.halfZ)),
    })
    body.position.set(seg.x, seg.y, seg.z)
    const q = new Quaternion()
    q.setFromAxisAngle(up, seg.yaw)
    body.quaternion.copy(q)
    body.updateAABB()
    world.addBody(body)
    barriers.push(body)
  }

  return {
    ground,
    barriers,
    material,
    destroy() {
      world.removeBody(ground)
      for (let i = 0; i < barriers.length; i++) {
        world.removeBody(barriers[i])
      }
      barriers.length = 0
    },
  }
}
