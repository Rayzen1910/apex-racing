// Procedural Formula car view with lightweight metallic clearcoat paint (tier-gated).
import {
  Group,
  Mesh,
  BoxGeometry,
  CylinderGeometry,
  SphereGeometry,
  TorusGeometry,
  MeshPhysicalMaterial,
  MeshStandardMaterial,
  Vector3,
} from 'three'
import { getQualityPreset } from '../effects/qualityTiers.js'

export function createCarView(scene, cfg, livery = {}, options = {}) {
  const initialPreset = getQualityPreset(options.qualityTier ?? 'medium')
  const geometries = []
  const materials = []
  const trackGeo = (g) => { geometries.push(g); return g }
  const trackMat = (m) => { materials.push(m); return m }

  const paintMat = (color, metalness = 0.28, roughness = 0.34) => trackMat(new MeshPhysicalMaterial({
    color,
    metalness,
    roughness,
    clearcoat: initialPreset.clearcoat ? 0.92 : 0.0,
    clearcoatRoughness: 0.14,
    envMapIntensity: initialPreset.envMap ? 1.05 : 0.0,
  }))
  const stdMat = (color, metalness = 0.08, roughness = 0.78) => trackMat(new MeshStandardMaterial({
    color,
    metalness,
    roughness,
    envMapIntensity: initialPreset.envMap ? 0.65 : 0.0,
  }))

  const red = paintMat(livery.primary ?? 0xd7263d, 0.32, 0.32)
  const dark = stdMat(0x16181c, 0.12, 0.76)
  const white = paintMat(livery.accent ?? 0xf2f2f2, 0.18, 0.36)
  const helmetMat = paintMat(livery.helmet ?? 0xf2f2f2, 0.15, 0.24)
  const metal = stdMat(0xa5b0bc, 0.78, 0.32)
  const clearcoatMats = [red, white, helmetMat]
  const stdMats = [dark, metal]

  const chassis = new Group()
  const add = (geo, m, x, y, z, parent = chassis) => { const o = new Mesh(geo, m); o.position.set(x, y, z); parent.add(o); return o }
  const box = (w, h, d, m, x, y, z, p) => add(trackGeo(new BoxGeometry(w, h, d)), m, x, y, z, p)

  box(1.5, 0.06, 3.0, dark, 0, -0.1, -0.2)                       // floor
  box(0.45, 0.22, 1.5, red, 0, 0.07, 1.45); box(0.25, 0.14, 0.6, white, 0, 0.02, 2.4) // nose
  for (const s of [-1, 1]) {
    box(0.42, 0.3, 1.5, red, s * 0.48, 0.07, -0.35)              // sidepod
    box(0.14, 0.26, 1.1, red, s * 0.31, 0.12, 0.3)               // open cockpit sides
    box(0.05, 0.3, 0.55, red, s * 0.95, 0.0, 2.45)               // front endplates
    box(0.05, 0.6, 0.55, red, s * 0.68, 0.5, -2.15)              // rear endplates
    box(0.06, 0.5, 0.12, dark, s * 0.18, 0.3, -2.05)             // rear wing pylons
    box(0.2, 0.08, 0.08, dark, s * 0.45, 0.35, 0.65)             // mirrors
  }
  box(1.9, 0.05, 0.42, white, 0, -0.08, 2.45); box(1.8, 0.04, 0.2, red, 0, 0.03, 2.3) // front wing
  box(1.35, 0.06, 0.42, white, 0, 0.72, -2.15); box(1.35, 0.04, 0.2, red, 0, 0.56, -2.25) // rear wing
  box(0.42, 0.45, 1.3, red, 0, 0.3, -0.95)                       // engine cover
  add(trackGeo(new SphereGeometry(0.17, 12, 10)), helmetMat, 0, 0.36, 0.1) // driver helmet
  const halo = add(trackGeo(new TorusGeometry(0.3, 0.03, 6, 16, Math.PI)), dark, 0, 0.45, 0.35)
  halo.rotation.x = Math.PI / 2
  box(0.05, 0.3, 0.05, dark, 0, 0.32, 0.65)
  scene.add(chassis)

  const tyre = trackGeo(new CylinderGeometry(cfg.wheelRadius, cfg.wheelRadius, 1, 20))
  tyre.rotateZ(Math.PI / 2)
  const wheels = [0, 1, 2, 3].map((i) => {
    const w = new Group(), width = i < 2 ? 0.32 : 0.42
    add(tyre, dark, 0, 0, 0, w).scale.x = width
    box(width + 0.02, 0.36, 0.07, metal, 0, 0, 0, w)             // spoke shows rotation
    box(width + 0.02, 0.07, 0.36, metal, 0, 0, 0, w)
    scene.add(w)
    return w
  })
  // two wishbone arms and a pushrod per wheel, re-aimed as the suspension moves
  const unit = trackGeo(new CylinderGeometry(0.022, 0.022, 1, 6))
  const arms = [0, 1, 2, 3].flatMap((i) => [[0.02, -0.25], [0.02, 0.25], [0.3, 0]].map(([y, dz]) => ({
    i, mesh: add(unit, metal, 0, 0, 0), from: new Vector3((i % 2 ? -1 : 1) * 0.2, y, (i < 2 ? 1 : -1) * cfg.axleZ + dz),
  })))
  const up = new Vector3(0, 1, 0), end = new Vector3()

  return {
    chassis,
    applyQuality(tier) {
      const preset = getQualityPreset(tier)
      const cc = preset.clearcoat ? 0.92 : 0.0
      const env = preset.envMap ? 1.05 : 0.0
      for (let i = 0; i < clearcoatMats.length; i++) {
        const m = clearcoatMats[i]
        m.clearcoat = cc
        m.envMapIntensity = env
        m.needsUpdate = true
      }
      const stdEnv = preset.envMap ? 0.65 : 0.0
      for (let i = 0; i < stdMats.length; i++) {
        stdMats[i].envMapIntensity = stdEnv
        stdMats[i].needsUpdate = true
      }
    },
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
    dispose() {
      scene.remove(chassis)
      for (let i = 0; i < wheels.length; i++) scene.remove(wheels[i])
      for (let i = 0; i < geometries.length; i++) geometries[i].dispose()
      for (let i = 0; i < materials.length; i++) materials[i].dispose()
      geometries.length = 0
      materials.length = 0
    },
  }
}
