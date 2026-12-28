// Temporary procedural model. Visual only.
import { Group, Mesh, BoxGeometry, CylinderGeometry, SphereGeometry, TorusGeometry, MeshLambertMaterial, Vector3 } from 'three'

export function createCarView(scene, cfg, livery = {}) {
  const mat = (c) => new MeshLambertMaterial({ color: c })
  const red = mat(livery.primary ?? 0xd7263d)
  const dark = mat(0x16181c)
  const white = mat(livery.accent ?? 0xf2f2f2)
  const helmetMat = mat(livery.helmet ?? 0xf2f2f2)
  const metal = mat(0x9aa3ad)
  const chassis = new Group()
  const add = (geo, m, x, y, z, parent = chassis) => { const o = new Mesh(geo, m); o.position.set(x, y, z); parent.add(o); return o }
  const box = (w, h, d, m, x, y, z, p) => add(new BoxGeometry(w, h, d), m, x, y, z, p)

  box(1.5, 0.06, 3.0, dark, 0, -0.1, -0.2)                       // floor
  box(0.45, 0.22, 1.5, red, 0, 0.07, 1.45); box(0.25, 0.14, 0.6, white, 0, 0.02, 2.4) // nose
  for (const s of [-1, 1]) {
    box(0.42, 0.3, 1.5, red, s * 0.48, 0.07, -0.35)              // sidepod
    box(0.14, 0.26, 1.1, red, s * 0.31, 0.12, 0.3)               // open cockpit sides
    box(0.05, 0.3, 0.55, red, s * 0.95, 0.0, 2.45)               // front endplates
    box(0.05, 0.6, 0.55, red, s * 0.68, 0.5, -2.15)              // rear endplates
    box(0.06, 0.5, 0.12, dark, s * 0.18, 0.3, -2.05)             // rear wing pylons
    add(new BoxGeometry(0.2, 0.08, 0.08), dark, s * 0.45, 0.35, 0.65) // mirrors
  }
  box(1.9, 0.05, 0.42, white, 0, -0.08, 2.45); box(1.8, 0.04, 0.2, red, 0, 0.03, 2.3) // front wing
  box(1.35, 0.06, 0.42, white, 0, 0.72, -2.15); box(1.35, 0.04, 0.2, red, 0, 0.56, -2.25) // rear wing
  box(0.42, 0.45, 1.3, red, 0, 0.3, -0.95)                       // engine cover
  add(new SphereGeometry(0.17, 12, 10), helmetMat, 0, 0.36, 0.1)     // driver helmet
  const halo = add(new TorusGeometry(0.3, 0.03, 6, 16, Math.PI), dark, 0, 0.45, 0.35); halo.rotation.x = Math.PI / 2
  box(0.05, 0.3, 0.05, dark, 0, 0.32, 0.65)
  scene.add(chassis)

  const tyre = new CylinderGeometry(cfg.wheelRadius, cfg.wheelRadius, 1, 20); tyre.rotateZ(Math.PI / 2)
  const wheels = [0, 1, 2, 3].map((i) => {
    const w = new Group(), width = i < 2 ? 0.32 : 0.42
    add(tyre, dark, 0, 0, 0, w).scale.x = width
    box(width + 0.02, 0.36, 0.07, metal, 0, 0, 0, w)             // spoke shows rotation
    box(width + 0.02, 0.07, 0.36, metal, 0, 0, 0, w)
    scene.add(w)
    return w
  })
  // two wishbone arms and a pushrod per wheel, re-aimed as the suspension moves
  const unit = new CylinderGeometry(0.022, 0.022, 1, 6)
  const arms = [0, 1, 2, 3].flatMap((i) => [[0.02, -0.25], [0.02, 0.25], [0.3, 0]].map(([y, dz]) => ({
    i, mesh: add(unit, metal, 0, 0, 0), from: new Vector3((i % 2 ? -1 : 1) * 0.2, y, (i < 2 ? 1 : -1) * cfg.axleZ + dz),
  })))
  const up = new Vector3(0, 1, 0), end = new Vector3()

  return {
    chassis,
    setVisible(visible) {
      chassis.visible = visible
      for (let i = 0; i < wheels.length; i++) wheels[i].visible = visible
    },
    sync(position, quaternion, vehicle) {
      chassis.position.copy(position)
      chassis.quaternion.copy(quaternion)
      chassis.updateMatrixWorld()
      vehicle.wheelInfos.forEach((info, i) => {
        vehicle.updateWheelTransform(i)
        const t = info.worldTransform
        // keep wheels attached to the interpolated chassis
        wheels[i].position.copy(t.position).sub(vehicle.chassisBody.position).add(position)
        wheels[i].quaternion.copy(t.quaternion)
      })
      for (const a of arms) {
        chassis.worldToLocal(end.copy(wheels[a.i].position)).sub(a.from)
        a.mesh.scale.y = end.length()
        a.mesh.position.copy(a.from).addScaledVector(end, 0.5)
        a.mesh.quaternion.setFromUnitVectors(up, end.normalize())
      }
    },
  }
}
