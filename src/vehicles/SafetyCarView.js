// Lightweight procedural fictional Safety Car 3D entity (spline-driven, zero cannon-es body).
import {
  BoxGeometry,
  CanvasTexture,
  CylinderGeometry,
  Group,
  Mesh,
  MeshPhysicalMaterial,
  MeshStandardMaterial,
  PlaneGeometry,
  SRGBColorSpace,
} from 'three'

function createScBadgeTexture() {
  if (typeof document === 'undefined') return null
  const canvas = document.createElement('canvas')
  canvas.width = 256
  canvas.height = 96
  const ctx = canvas.getContext('2d')
  if (!ctx) return null
  ctx.fillStyle = '#0E1116'
  ctx.fillRect(0, 0, 256, 96)
  ctx.fillStyle = '#FA9129'
  ctx.fillRect(0, 0, 256, 12)
  ctx.fillRect(0, 84, 256, 12)
  ctx.font = '900 54px "Barlow Condensed", system-ui, sans-serif'
  ctx.fillStyle = '#F3F5F8'
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  ctx.fillText('SC · PACE', 128, 50)
  const tex = new CanvasTexture(canvas)
  tex.colorSpace = SRGBColorSpace
  tex.needsUpdate = true
  return tex
}

function sampleCircuit(circuit, sRaw, out) {
  const pts = circuit.points
  const n = pts.length
  const total = circuit.length
  const s = ((sRaw % total) + total) % total
  let idx = 0
  for (let i = 0; i < n; i++) {
    if (pts[i].s <= s) idx = i
    else break
  }
  const a = pts[idx]
  const b = pts[(idx + 1) % n]
  const nextS = idx === n - 1 ? total : b.s
  const segLen = Math.max(1e-6, nextS - a.s)
  const u = (s - a.s) / segLen
  const tx = a.tx + (b.tx - a.tx) * u
  const tz = a.tz + (b.tz - a.tz) * u
  out.x = a.x + (b.x - a.x) * u
  out.z = a.z + (b.z - a.z) * u
  out.yaw = Math.atan2(tx, tz)
  return out
}

export function createSafetyCarView(scene, circuit) {
  const group = new Group()
  group.visible = false

  const geos = []
  const mats = []
  const texs = []
  const regG = (g) => { geos.push(g); return g }
  const regM = (m) => { mats.push(m); return m }

  const bodyMat = regM(new MeshPhysicalMaterial({
    color: 0xdbe2ea,
    metalness: 0.58,
    roughness: 0.24,
    clearcoat: 0.65,
    clearcoatRoughness: 0.1,
  }))
  const stripeMat = regM(new MeshStandardMaterial({ color: 0xe1062c, roughness: 0.3, metalness: 0.35 }))
  const amberTrimMat = regM(new MeshStandardMaterial({ color: 0xfa9129, roughness: 0.32, metalness: 0.3 }))
  const carbonMat = regM(new MeshStandardMaterial({ color: 0x181d25, roughness: 0.6, metalness: 0.25 }))
  const glassMat = regM(new MeshPhysicalMaterial({ color: 0x0b1220, metalness: 0.72, roughness: 0.12 }))
  const tyreMat = regM(new MeshStandardMaterial({ color: 0x1a1e24, roughness: 0.88, metalness: 0.05 }))
  const rimMat = regM(new MeshStandardMaterial({ color: 0x9aa4b2, roughness: 0.35, metalness: 0.65 }))
  const headMat = regM(new MeshStandardMaterial({ color: 0xffffff, emissive: 0xe2f2ff, emissiveIntensity: 1.8 }))
  const tailMat = regM(new MeshStandardMaterial({ color: 0x450a0a, emissive: 0xe1062c, emissiveIntensity: 1.6 }))
  const strobeAmberL = regM(new MeshStandardMaterial({ color: 0x3b2205, emissive: 0xfa9129, emissiveIntensity: 0.2 }))
  const strobeAmberR = regM(new MeshStandardMaterial({ color: 0x3b2205, emissive: 0xfa9129, emissiveIntensity: 0.2 }))
  const strobeGreenC = regM(new MeshStandardMaterial({ color: 0x06281c, emissive: 0x16c784, emissiveIntensity: 0.0 }))

  const badgeTex = createScBadgeTexture()
  if (badgeTex) texs.push(badgeTex)
  const badgeMat = regM(new MeshStandardMaterial({
    map: badgeTex ?? undefined,
    color: badgeTex ? 0xffffff : 0xfa9129,
    roughness: 0.35,
  }))

  const add = (geo, mat, x, y, z) => {
    const m = new Mesh(geo, mat)
    m.position.set(x, y, z)
    m.castShadow = false
    m.receiveShadow = false
    group.add(m)
    return m
  }

  // Sleek sport-coupe silhouette (approx 4.6m long x 1.92m wide)
  add(regG(new BoxGeometry(1.88, 0.44, 4.45)), bodyMat, 0, 0.56, 0)
  add(regG(new BoxGeometry(1.52, 0.42, 2.05)), glassMat, 0, 0.96, -0.18)
  add(regG(new BoxGeometry(1.42, 0.08, 1.32)), bodyMat, 0, 1.18, -0.22)
  add(regG(new BoxGeometry(0.24, 0.04, 4.46)), stripeMat, 0, 0.79, 0)
  add(regG(new BoxGeometry(1.90, 0.06, 0.65)), amberTrimMat, 0, 0.44, 1.65)
  add(regG(new BoxGeometry(1.92, 0.06, 0.50)), carbonMat, 0, 0.34, 2.18)
  add(regG(new BoxGeometry(1.78, 0.06, 0.34)), carbonMat, 0, 1.02, -2.02)
  for (const s of [-1, 1]) {
    add(regG(new BoxGeometry(0.36, 0.09, 0.12)), headMat, s * 0.64, 0.62, 2.22)
    add(regG(new BoxGeometry(0.05, 0.28, 0.24)), carbonMat, s * 0.48, 0.88, -2.00)
  }
  add(regG(new BoxGeometry(1.62, 0.09, 0.08)), tailMat, 0, 0.66, -2.23)

  // Side SC badges
  const badgeGeo = regG(new PlaneGeometry(0.95, 0.32))
  const lBadge = add(badgeGeo, badgeMat, 0.95, 0.58, 0.05)
  lBadge.rotation.y = Math.PI / 2
  const rBadge = add(badgeGeo, badgeMat, -0.95, 0.58, 0.05)
  rBadge.rotation.y = -Math.PI / 2

  // Roof strobe lightbar: alternating amber outer LEDs + center green status LED
  add(regG(new BoxGeometry(1.06, 0.08, 0.22)), carbonMat, 0, 1.26, -0.18)
  add(regG(new BoxGeometry(0.32, 0.09, 0.18)), strobeAmberL, 0.36, 1.29, -0.18)
  add(regG(new BoxGeometry(0.32, 0.09, 0.18)), strobeAmberR, -0.36, 1.29, -0.18)
  add(regG(new BoxGeometry(0.24, 0.09, 0.18)), strobeGreenC, 0, 1.29, -0.18)

  // Lightweight fixed wheels
  const wheelGeo = regG(new CylinderGeometry(0.34, 0.34, 0.26, 14).rotateZ(Math.PI / 2))
  const rimGeo = regG(new CylinderGeometry(0.20, 0.20, 0.27, 12).rotateZ(Math.PI / 2))
  for (const [wx, wz] of [[0.86, 1.48], [-0.86, 1.48], [0.86, -1.48], [-0.86, -1.48]]) {
    add(wheelGeo, tyreMat, wx, 0.34, wz)
    add(rimGeo, rimMat, wx, 0.34, wz)
  }

  scene.add(group)

  const sampleScratch = { x: 0, z: 0, yaw: 0 }
  let strobePhase = 0

  return {
    group,
    update(visible, arcS, inThisLap, dt = 0) {
      const show = Boolean(visible)
      if (group.visible !== show) group.visible = show
      if (!show) return

      sampleCircuit(circuit, arcS, sampleScratch)
      group.position.set(sampleScratch.x, 0.0, sampleScratch.z)
      group.rotation.y = sampleScratch.yaw

      const hz = inThisLap ? 8.5 : 4.2
      strobePhase += Math.max(0, Number(dt) || 0) * hz
      const alt = (Math.floor(strobePhase) % 2) === 0
      strobeAmberL.emissiveIntensity = alt ? 4.2 : 0.15
      strobeAmberR.emissiveIntensity = alt ? 0.15 : 4.2
      strobeGreenC.emissiveIntensity = 0.0
    },
    dispose() {
      scene.remove(group)
      for (let i = 0; i < geos.length; i++) geos[i].dispose()
      for (let i = 0; i < mats.length; i++) mats[i].dispose()
      for (let i = 0; i < texs.length; i++) texs[i].dispose()
      geos.length = 0
      mats.length = 0
      texs.length = 0
    },
  }
}
