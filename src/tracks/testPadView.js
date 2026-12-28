import { Group, Mesh, BoxGeometry, PlaneGeometry, MeshLambertMaterial, MeshBasicMaterial, Shape, ShapeGeometry, DoubleSide } from 'three'
import { PAD } from './testPad.js'

export function createPadView(walls) {
  const g = new Group()
  const flat = (geo, color, x, y, z) => {
    const m = new Mesh(geo, new MeshBasicMaterial({ color, side: DoubleSide }))
    m.rotation.x = -Math.PI / 2
    m.position.set(x, y, z)
    g.add(m)
  }
  const ground = new Mesh(new PlaneGeometry(PAD.halfX * 2, PAD.halfZ * 2), new MeshLambertMaterial({ color: 0x3b4148 }))
  ground.rotation.x = -Math.PI / 2
  g.add(ground)
  walls.forEach(({ half, pos }, i) => {
    const m = new Mesh(new BoxGeometry(...half.map((h) => h * 2)), new MeshLambertMaterial({ color: i < 2 ? 0xd7263d : 0xf4d35e }))
    m.position.set(...pos)
    g.add(m)
  })
  // forward (+Z) chevrons and distance stripes every 50 m (yellow every 100 m)
  const arrow = new Shape().moveTo(0, 3).lineTo(2, 0).lineTo(0.8, 0).lineTo(0.8, -3).lineTo(-0.8, -3).lineTo(-0.8, 0).lineTo(-2, 0)
  const arrowGeo = new ShapeGeometry(arrow)
  arrowGeo.scale(1, -1, 1) // so it points to +Z once laid flat
  for (let z = -450; z <= 450; z += 25) {
    flat(arrowGeo, 0xffffff, 0, 0.02, z + 12)
    if (z % 50 === 0) flat(new PlaneGeometry(40, 0.5), z % 100 === 0 ? 0xf4d35e : 0x9aa3ad, 0, 0.015, z)
    for (const x of [-20, 20]) {
      const post = new Mesh(new BoxGeometry(0.4, 1.2, 0.4), new MeshLambertMaterial({ color: x > 0 ? 0x2ec4b6 : 0xff9f1c }))
      post.position.set(x, 0.6, z)
      // visual only, outside the driving lane markers
      g.add(post)
    }
  }
  return g
}
