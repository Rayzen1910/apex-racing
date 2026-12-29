// Procedural Formula car view with lightweight metallic clearcoat paint (tier-gated).
import {
  Group,
  Mesh,
  BoxGeometry,
  CylinderGeometry,
  PlaneGeometry,
  SphereGeometry,
  TorusGeometry,
  MeshPhysicalMaterial,
  MeshStandardMaterial,
  MeshBasicMaterial,
  CanvasTexture,
  Vector3,
} from 'three'
import { getQualityPreset } from '../effects/qualityTiers.js'

// Pure helper for reactive brake light & disc glow intensities (unit-testable).
export function computeBrakeLightState(brake = 0, speed = 0, brakeGlowEnabled = false, out = null) {
  const b = Math.max(0, Math.min(1, Number(brake) || 0))
  const s = Math.max(0, Number(speed) || 0)
  const target = out ?? { lightIntensity: 0, glowIntensity: 0 }
  target.lightIntensity = b > 0.1 ? 1.8 + b * 2.2 : 0.0
  target.glowIntensity = (brakeGlowEnabled && b > 0.35 && s > 10)
    ? Math.min(1, (b - 0.35) / 0.65) * Math.min(1, s / 45) * 2.4
    : 0.0
  return target
}

function createContactShadowTexture() {
  if (typeof document === 'undefined') return null
  const w = 128
  const h = 256
  const canvas = document.createElement('canvas')
  canvas.width = w
  canvas.height = h
  const ctx = canvas.getContext('2d')
  if (!ctx) return null
  ctx.clearRect(0, 0, w, h)
  ctx.save()
  ctx.translate(w * 0.5, h * 0.5)
  ctx.scale(1, h / w)
  const grad = ctx.createRadialGradient(0, 0, w * 0.12, 0, 0, w * 0.5)
  grad.addColorStop(0, 'rgba(0,0,0,0.52)')
  grad.addColorStop(0.55, 'rgba(0,0,0,0.28)')
  grad.addColorStop(1, 'rgba(0,0,0,0.0)')
  ctx.fillStyle = grad
  ctx.beginPath()
  ctx.arc(0, 0, w * 0.5, 0, Math.PI * 2)
  ctx.fill()
  ctx.restore()
  const tex = new CanvasTexture(canvas)
  tex.needsUpdate = true
  return tex
}

export function createCarView(scene, cfg, livery = {}, options = {}) {
  let activePreset = getQualityPreset(options.qualityTier ?? 'medium')
  const geometries = []
  const materials = []
  const textures = []
  const trackGeo = (g) => { geometries.push(g); return g }
  const trackMat = (m) => { materials.push(m); return m }

  const paintMat = (color, metalness = 0.28, roughness = 0.34) => trackMat(new MeshPhysicalMaterial({
    color,
    metalness,
    roughness,
    clearcoat: activePreset.clearcoat ? 0.92 : 0.0,
    clearcoatRoughness: 0.14,
    envMapIntensity: activePreset.envMap ? 1.05 : 0.0,
  }))
  const stdMat = (color, metalness = 0.08, roughness = 0.78) => trackMat(new MeshStandardMaterial({
    color,
    metalness,
    roughness,
    envMapIntensity: activePreset.envMap ? 0.65 : 0.0,
  }))

  const red = paintMat(livery.primary ?? 0xd7263d, 0.32, 0.32)
  const dark = stdMat(0x16181c, 0.12, 0.76)
  const white = paintMat(livery.accent ?? 0xf2f2f2, 0.18, 0.36)
  const helmetMat = paintMat(livery.helmet ?? 0xf2f2f2, 0.15, 0.24)
  const metal = stdMat(0xa5b0bc, 0.78, 0.32)
  const brakeLightMat = trackMat(new MeshStandardMaterial({
    color: 0x3b0a0e,
    emissive: 0xff1a2b,
    emissiveIntensity: 0.0,
    roughness: 0.25,
    metalness: 0.1,
  }))
  const brakeGlowMat = trackMat(new MeshStandardMaterial({
    color: 0x262626,
    emissive: 0xff5a1f,
    emissiveIntensity: 0.0,
    roughness: 0.45,
    metalness: 0.3,
  }))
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
  // Reactive rear crash-structure brake light (Low+ tiers)
  box(0.14, 0.18, 0.06, brakeLightMat, 0, 0.1, -2.26)
  add(trackGeo(new SphereGeometry(0.17, 12, 10)), helmetMat, 0, 0.36, 0.1) // driver helmet
  const halo = add(trackGeo(new TorusGeometry(0.3, 0.03, 6, 16, Math.PI)), dark, 0, 0.45, 0.35)
  halo.rotation.x = Math.PI / 2
  box(0.05, 0.3, 0.05, dark, 0, 0.32, 0.65)
  scene.add(chassis)

  // Cheap fake contact shadow blob quad beneath car (visible when real shadows are off)
  const shadowTex = createContactShadowTexture()
  if (shadowTex) textures.push(shadowTex)
  const shadowGeo = trackGeo(new PlaneGeometry(2.7, 5.4))
  const shadowMat = trackMat(new MeshBasicMaterial({
    map: shadowTex ?? undefined,
    color: shadowTex ? 0xffffff : 0x000000,
    transparent: true,
    opacity: shadowTex ? 0.92 : 0.32,
    depthWrite: false,
  }))
  const contactShadow = new Mesh(shadowGeo, shadowMat)
  contactShadow.rotation.x = -Math.PI / 2
  contactShadow.position.y = 0.026
  contactShadow.visible = Boolean(activePreset.contactShadow && !activePreset.shadows)
  scene.add(contactShadow)

  const tyre = trackGeo(new CylinderGeometry(cfg.wheelRadius, cfg.wheelRadius, 1, 20))
  tyre.rotateZ(Math.PI / 2)
  const brakeDiscGeo = trackGeo(new CylinderGeometry(cfg.wheelRadius * 0.56, cfg.wheelRadius * 0.56, 0.08, 12))
  brakeDiscGeo.rotateZ(Math.PI / 2)
  const wheels = [0, 1, 2, 3].map((i) => {
    const w = new Group(), width = i < 2 ? 0.32 : 0.42
    add(tyre, dark, 0, 0, 0, w).scale.x = width
    add(brakeDiscGeo, brakeGlowMat, 0, 0, 0, w)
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
  const up = new Vector3(0, 1, 0), end = new Vector3(), fwd = new Vector3()
  const brakeScratch = { lightIntensity: 0, glowIntensity: 0 }
  let isCarVisible = true

  return {
    chassis,
    contactShadow,
    applyQuality(tier) {
      activePreset = getQualityPreset(tier)
      const cc = activePreset.clearcoat ? 0.92 : 0.0
      const env = activePreset.envMap ? 1.05 : 0.0
      for (let i = 0; i < clearcoatMats.length; i++) {
        const m = clearcoatMats[i]
        m.clearcoat = cc
        m.envMapIntensity = env
        m.needsUpdate = true
      }
      const stdEnv = activePreset.envMap ? 0.65 : 0.0
      for (let i = 0; i < stdMats.length; i++) {
        stdMats[i].envMapIntensity = stdEnv
        stdMats[i].needsUpdate = true
      }
      contactShadow.visible = isCarVisible && Boolean(activePreset.contactShadow && !activePreset.shadows)
      if (!activePreset.brakeGlow) brakeGlowMat.emissiveIntensity = 0.0
    },
    setVisible(visible) {
      isCarVisible = Boolean(visible)
      chassis.visible = isCarVisible
      contactShadow.visible = isCarVisible && Boolean(activePreset.contactShadow && !activePreset.shadows)
      for (let i = 0; i < wheels.length; i++) wheels[i].visible = isCarVisible
    },
    sync(position, quaternion, vehicle, carState = null) {
      chassis.position.copy(position)
      chassis.quaternion.copy(quaternion)
      chassis.updateMatrixWorld()
      if (contactShadow.visible) {
        fwd.set(0, 0, 1).applyQuaternion(quaternion)
        contactShadow.position.set(position.x, 0.026, position.z)
        contactShadow.rotation.set(-Math.PI / 2, 0, Math.atan2(fwd.x, fwd.z))
      }
      if (carState) {
        computeBrakeLightState(carState.brake, carState.speed, activePreset.brakeGlow, brakeScratch)
        brakeLightMat.emissiveIntensity = activePreset.brakeLight ? brakeScratch.lightIntensity : 0.0
        brakeGlowMat.emissiveIntensity = brakeScratch.glowIntensity
      }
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
      scene.remove(contactShadow)
      for (let i = 0; i < wheels.length; i++) scene.remove(wheels[i])
      for (let i = 0; i < geometries.length; i++) geometries[i].dispose()
      for (let i = 0; i < materials.length; i++) materials[i].dispose()
      for (let i = 0; i < textures.length; i++) textures[i].dispose()
      geometries.length = 0
      materials.length = 0
      textures.length = 0
    },
  }
}
