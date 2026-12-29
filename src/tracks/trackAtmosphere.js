// Procedural Formula-style trackside atmosphere using InstancedMesh and CanvasTexture signage.
// Zero external or copyrighted assets. All props are placed strictly outside collision barriers.
import {
  Group,
  Mesh,
  BoxGeometry,
  CylinderGeometry,
  PlaneGeometry,
  ConeGeometry,
  MeshLambertMaterial,
  MeshStandardMaterial,
  MeshBasicMaterial,
  InstancedMesh,
  Object3D,
  Color,
  CanvasTexture,
  SRGBColorSpace,
} from 'three'
import {
  FICTIONAL_SPONSORS,
  BRAKING_DISTANCES,
  getAtmosphereDensity,
  computeStartLightsState,
  buildAtmosphereLayout,
} from './trackAtmosphereData.js'

const SPONSOR_PALETTES = Object.freeze({
  APEX: { bg: '#0e1116', fg: '#f8fafc', accent: '#e1062c' },
  VELOX: { bg: '#111827', fg: '#f8fafc', accent: '#16c784' },
  SOLARIS: { bg: '#181d25', fg: '#fef08a', accent: '#f59e0b' },
  VALKYRIE: { bg: '#0f172a', fg: '#e2e8f0', accent: '#38bdf8' },
  VERIDIAN: { bg: '#064e3b', fg: '#ecfdf5', accent: '#16c784' },
  KINETIC: { bg: '#1e1b4b', fg: '#eef2ff', accent: '#f43f5e' },
})

const SPECTATOR_COLORS = [
  0xe1062c,
  0xf8fafc,
  0x38bdf8,
  0xfacc15,
  0x16c784,
  0x64748b,
  0xf97316,
  0xa78bfa,
  0xe2e8f0,
  0x0f172a,
]

function makeSignTexture(width, height, drawFn) {
  const canvas = document.createElement('canvas')
  canvas.width = width
  canvas.height = height
  const ctx = canvas.getContext('2d')
  drawFn(ctx, width, height)
  const tex = new CanvasTexture(canvas)
  tex.colorSpace = SRGBColorSpace
  tex.needsUpdate = true
  return tex
}

function createSponsorTexture(name) {
  const pal = SPONSOR_PALETTES[name] ?? SPONSOR_PALETTES.APEX
  return makeSignTexture(512, 128, (ctx, w, h) => {
    ctx.fillStyle = pal.bg
    ctx.fillRect(0, 0, w, h)
    ctx.fillStyle = pal.accent
    ctx.fillRect(0, 0, w, 14)
    ctx.fillRect(0, h - 14, w, 14)
    ctx.fillRect(0, 0, 18, h)
    ctx.fillRect(w - 18, 0, 18, h)
    ctx.fillStyle = pal.fg
    ctx.font = 'bold 64px system-ui, -apple-system, sans-serif'
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    ctx.fillText(name, w * 0.5, h * 0.52)
  })
}

function createBrakingTexture(label) {
  return makeSignTexture(256, 160, (ctx, w, h) => {
    ctx.fillStyle = '#0e1116'
    ctx.fillRect(0, 0, w, h)
    ctx.strokeStyle = '#e1062c'
    ctx.lineWidth = 12
    ctx.strokeRect(6, 6, w - 12, h - 12)
    ctx.fillStyle = '#f8fafc'
    ctx.font = 'bold 96px system-ui, -apple-system, sans-serif'
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    ctx.fillText(label, w * 0.5, h * 0.53)
  })
}

function createGarageBayTexture(bayNum) {
  const label = String(bayNum).padStart(2, '0')
  return makeSignTexture(256, 192, (ctx, w, h) => {
    ctx.fillStyle = '#181d25'
    ctx.fillRect(0, 0, w, h)
    // Header fascia with bay number
    ctx.fillStyle = '#0e1116'
    ctx.fillRect(0, 0, w, 46)
    ctx.fillStyle = '#e1062c'
    ctx.fillRect(0, 44, w, 6)
    ctx.fillStyle = '#f8fafc'
    ctx.font = 'bold 28px system-ui, -apple-system, sans-serif'
    ctx.textAlign = 'left'
    ctx.textBaseline = 'middle'
    ctx.fillText(`BAY ${label}`, 16, 24)
    ctx.fillStyle = '#16c784'
    ctx.textAlign = 'right'
    ctx.fillText('APEX', w - 16, 24)
    // Roller door slats
    ctx.fillStyle = '#252c38'
    ctx.fillRect(16, 62, w - 32, h - 72)
    ctx.strokeStyle = '#334155'
    ctx.lineWidth = 2
    for (let y = 78; y < h - 14; y += 16) {
      ctx.beginPath()
      ctx.moveTo(18, y)
      ctx.lineTo(w - 18, y)
      ctx.stroke()
    }
  })
}

function createTowerTexture() {
  return makeSignTexture(256, 384, (ctx, w, h) => {
    ctx.fillStyle = '#0e1116'
    ctx.fillRect(0, 0, w, h)
    ctx.fillStyle = '#e1062c'
    ctx.fillRect(0, 0, w, 16)
    ctx.fillStyle = '#f8fafc'
    ctx.font = 'bold 40px system-ui, -apple-system, sans-serif'
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    ctx.fillText('APEX', w * 0.5, 58)
    ctx.fillStyle = '#16c784'
    ctx.font = 'bold 26px system-ui, -apple-system, sans-serif'
    ctx.fillText('TIMING', w * 0.5, 98)
    // Window bands
    for (let row = 0; row < 4; row++) {
      const y = 132 + row * 56
      ctx.fillStyle = '#1e293b'
      ctx.fillRect(20, y, w - 40, 38)
      ctx.fillStyle = row % 2 === 0 ? '#38bdf8' : '#e2e8f0'
      ctx.globalAlpha = 0.25
      ctx.fillRect(24, y + 4, w - 48, 12)
      ctx.globalAlpha = 1.0
    }
  })
}

function createGantryBannerTexture() {
  return makeSignTexture(1024, 128, (ctx, w, h) => {
    ctx.fillStyle = '#0e1116'
    ctx.fillRect(0, 0, w, h)
    ctx.fillStyle = '#e1062c'
    ctx.fillRect(0, 0, w, 12)
    ctx.fillRect(0, h - 12, w, 12)
    ctx.fillStyle = '#f8fafc'
    ctx.font = 'bold 54px system-ui, -apple-system, sans-serif'
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    ctx.fillText('APEX GRAND PRIX  •  START / FINISH', w * 0.5, h * 0.52)
  })
}

function deterministicHash(seed) {
  let x = Math.sin(seed * 12.9898 + 78.233) * 43758.5453
  return x - Math.floor(x)
}

export function createTrackAtmosphere(circuit, options = {}) {
  const group = new Group()
  group.name = 'trackAtmosphere'

  const geometries = []
  const materials = []
  const textures = []

  const trackGeo = (g) => { geometries.push(g); return g }
  const trackMat = (m) => { materials.push(m); return m }
  const trackTex = (t) => { textures.push(t); return t }

  const layout = buildAtmosphereLayout(circuit)
  const dummy = new Object3D()
  const tmpColor = new Color()

  // Shared materials
  const concreteMat = trackMat(new MeshLambertMaterial({ color: 0x3b424d }))
  const darkSteelMat = trackMat(new MeshLambertMaterial({ color: 0x181d25 }))
  const lightSteelMat = trackMat(new MeshLambertMaterial({ color: 0x64748b }))
  const roofMat = trackMat(new MeshLambertMaterial({ color: 0xe2e8f0 }))
  const redAccentMat = trackMat(new MeshLambertMaterial({ color: 0xe1062c }))
  const stairMat = trackMat(new MeshLambertMaterial({ color: 0x94a3b8 }))
  const whiteMat = trackMat(new MeshLambertMaterial({ color: 0xf1f5f9 }))

  // Cached sponsor textures
  const sponsorTextures = new Map()
  for (let i = 0; i < FICTIONAL_SPONSORS.length; i++) {
    const name = FICTIONAL_SPONSORS[i]
    sponsorTextures.set(name, trackTex(createSponsorTexture(name)))
  }

  // ---------------------------------------------------------------------------
  // 1. Multi-tier covered grandstands + instanced seated spectators
  // ---------------------------------------------------------------------------
  const spectatorPositions = []
  const spectatorColors = []
  const trussTransforms = []

  const tierStepDepth = 1.65
  const tierStepHeight = 0.82
  const baseElevation = 0.8

  for (let gsIdx = 0; gsIdx < layout.grandstands.length; gsIdx++) {
    const gs = layout.grandstands[gsIdx]
    const standGroup = new Group()
    standGroup.position.set(gs.x, 0, gs.z)
    standGroup.rotation.y = gs.yaw

    const totalDepth = gs.tiers * tierStepDepth
    const totalHeight = baseElevation + gs.tiers * tierStepHeight
    const accentMat = trackMat(new MeshLambertMaterial({ color: gs.accentColor }))

    // Back wall
    const backWallGeo = trackGeo(new BoxGeometry(gs.width, totalHeight + 3.0, 0.7))
    const backWall = new Mesh(backWallGeo, concreteMat)
    backWall.position.set(0, (totalHeight + 3.0) * 0.5, -totalDepth * 0.5 - 0.35)
    standGroup.add(backWall)

    // Stepped seating tiers
    for (let t = 0; t < gs.tiers; t++) {
      const y = baseElevation + t * tierStepHeight
      const z = totalDepth * 0.5 - (t + 0.5) * tierStepDepth
      const stepGeo = trackGeo(new BoxGeometry(gs.width, y, tierStepDepth))
      const stepMesh = new Mesh(stepGeo, t % 2 === 0 ? concreteMat : darkSteelMat)
      stepMesh.position.set(0, y * 0.5, z)
      standGroup.add(stepMesh)

      // Collect seated spectator block positions (skip aisle gaps)
      const aisleSpacing = 8.5
      const seatStepX = 1.15
      const numSeats = Math.floor((gs.width - 1.6) / seatStepX)
      for (let s = 0; s < numSeats; s++) {
        const localX = -((numSeats - 1) * seatStepX) * 0.5 + s * seatStepX
        const modAisle = Math.abs(localX % aisleSpacing)
        if (modAisle < 0.7 || modAisle > aisleSpacing - 0.7) continue

        const h = deterministicHash(gsIdx * 1000 + t * 100 + s)
        if (h < 0.14) continue // natural sparse empty seats

        const cosY = Math.cos(gs.yaw)
        const sinY = Math.sin(gs.yaw)
        const localZ = z
        const wx = gs.x + localX * cosY + localZ * sinY
        const wz = gs.z - localX * sinY + localZ * cosY
        spectatorPositions.push({
          x: wx,
          y: y + 0.42,
          z: wz,
          yaw: gs.yaw,
          scaleY: 0.85 + h * 0.35,
        })
        spectatorColors.push(SPECTATOR_COLORS[Math.floor(h * SPECTATOR_COLORS.length) % SPECTATOR_COLORS.length])
      }
    }

    // Stair aisles (3 vertical strips climbing the tiers)
    const aisleOffsets = gs.width > 30 ? [-9, 0, 9] : [-6.5, 6.5]
    const aisleLen = Math.hypot(totalDepth, gs.tiers * tierStepHeight)
    const aisleAngle = Math.atan2(gs.tiers * tierStepHeight, totalDepth)
    const aisleGeo = trackGeo(new BoxGeometry(1.1, 0.22, aisleLen))
    for (let a = 0; a < aisleOffsets.length; a++) {
      const aisle = new Mesh(aisleGeo, stairMat)
      aisle.position.set(aisleOffsets[a], baseElevation + gs.tiers * tierStepHeight * 0.5 + 0.12, 0)
      aisle.rotation.x = aisleAngle
      standGroup.add(aisle)
    }

    // Sloped overhanging roof + motorsport accent fascia
    const roofGeo = trackGeo(new BoxGeometry(gs.width + 1.4, 0.45, totalDepth + 3.2))
    const roof = new Mesh(roofGeo, roofMat)
    roof.position.set(0, totalHeight + 3.2, 0.8)
    roof.rotation.x = 0.08
    standGroup.add(roof)

    const fasciaGeo = trackGeo(new BoxGeometry(gs.width + 1.5, 0.65, 0.35))
    const fascia = new Mesh(fasciaGeo, accentMat)
    fascia.position.set(0, totalHeight + 2.8, totalDepth * 0.5 + 2.2)
    standGroup.add(fascia)

    // Front safety railing bar
    const railGeo = trackGeo(new BoxGeometry(gs.width, 0.2, 0.2))
    const rail = new Mesh(railGeo, lightSteelMat)
    rail.position.set(0, baseElevation + 0.9, totalDepth * 0.5)
    standGroup.add(rail)

    // Record steel support trusses for single InstancedMesh
    const pillarCount = Math.max(3, Math.floor(gs.width / 8.5))
    const cosY = Math.cos(gs.yaw)
    const sinY = Math.sin(gs.yaw)
    for (let p = 0; p < pillarCount; p++) {
      const lx = -gs.width * 0.46 + (p / (pillarCount - 1)) * (gs.width * 0.92)
      const lz = -totalDepth * 0.45
      trussTransforms.push({
        x: gs.x + lx * cosY + lz * sinY,
        y: (totalHeight + 3.1) * 0.5,
        z: gs.z - lx * sinY + lz * cosY,
        h: totalHeight + 3.1,
        yaw: gs.yaw,
      })
    }

    group.add(standGroup)
  }

  // Instanced steel support trusses
  const trussGeo = trackGeo(new BoxGeometry(0.45, 1, 0.55))
  const trusses = new InstancedMesh(trussGeo, lightSteelMat, Math.max(1, trussTransforms.length))
  for (let i = 0; i < trussTransforms.length; i++) {
    const tr = trussTransforms[i]
    dummy.position.set(tr.x, tr.y, tr.z)
    dummy.rotation.set(0, tr.yaw, 0)
    dummy.scale.set(1, tr.h, 1)
    dummy.updateMatrix()
    trusses.setMatrixAt(i, dummy.matrix)
  }
  trusses.count = trussTransforms.length
  trusses.instanceMatrix.needsUpdate = true
  group.add(trusses)

  // Instanced seated spectator blocks (single draw call across all grandstands!)
  const specGeo = trackGeo(new BoxGeometry(0.62, 0.78, 0.55))
  const specMat = trackMat(new MeshLambertMaterial({ color: 0xffffff }))
  const spectatorMesh = new InstancedMesh(specGeo, specMat, Math.max(1, spectatorPositions.length))
  for (let i = 0; i < spectatorPositions.length; i++) {
    const sp = spectatorPositions[i]
    dummy.position.set(sp.x, sp.y, sp.z)
    dummy.rotation.set(0, sp.yaw, 0)
    dummy.scale.set(1, sp.scaleY, 1)
    dummy.updateMatrix()
    spectatorMesh.setMatrixAt(i, dummy.matrix)
    tmpColor.setHex(spectatorColors[i])
    spectatorMesh.setColorAt(i, tmpColor)
  }
  spectatorMesh.count = spectatorPositions.length
  spectatorMesh.instanceMatrix.needsUpdate = true
  if (spectatorMesh.instanceColor) spectatorMesh.instanceColor.needsUpdate = true
  group.add(spectatorMesh)

  // ---------------------------------------------------------------------------
  // 2. Pit lane complex (opposite main grandstand)
  // ---------------------------------------------------------------------------
  const { building, pitWall, timingTower, canopyTents, pitExitLine } = layout.pitComplex
  const pitGroup = new Group()
  pitGroup.position.set(building.x, 0, building.z)
  pitGroup.rotation.y = building.yaw

  // Main building body
  const pitBodyGeo = trackGeo(new BoxGeometry(building.length, building.height, building.depth))
  const pitBody = new Mesh(pitBodyGeo, darkSteelMat)
  pitBody.position.set(0, building.height * 0.5, 0)
  pitGroup.add(pitBody)

  // Roof deck & upper hospitality glass band
  const pitRoofGeo = trackGeo(new BoxGeometry(building.length + 1.4, 0.6, building.depth + 1.6))
  const pitRoof = new Mesh(pitRoofGeo, roofMat)
  pitRoof.position.set(0, building.height + 0.3, 0.2)
  pitGroup.add(pitRoof)

  const pitTrimGeo = trackGeo(new BoxGeometry(building.length + 1.5, 0.45, 0.3))
  const pitTrim = new Mesh(pitTrimGeo, redAccentMat)
  pitTrim.position.set(0, building.height + 0.1, building.depth * 0.5 + 0.85)
  pitGroup.add(pitTrim)

  const glassBandMat = trackMat(new MeshStandardMaterial({ color: 0x1e293b, metalness: 0.4, roughness: 0.25 }))
  const glassBandGeo = trackGeo(new BoxGeometry(building.length - 1.5, 2.2, 0.2))
  const glassBand = new Mesh(glassBandGeo, glassBandMat)
  glassBand.position.set(0, building.height - 2.0, building.depth * 0.5 + 0.08)
  pitGroup.add(glassBand)

  // Numbered garage bays along front facade
  const bayWidth = (building.length - 4.0) / building.bays
  const bayGeo = trackGeo(new PlaneGeometry(bayWidth - 0.8, 4.2))
  for (let b = 0; b < building.bays; b++) {
    const tex = trackTex(createGarageBayTexture(b + 1))
    const mat = trackMat(new MeshBasicMaterial({ map: tex }))
    const bay = new Mesh(bayGeo, mat)
    const lx = -building.length * 0.5 + 2.0 + bayWidth * (b + 0.5)
    bay.position.set(lx, 2.15, building.depth * 0.5 + 0.12)
    pitGroup.add(bay)
  }
  group.add(pitGroup)

  // Pit wall
  const pitWallGeo = trackGeo(new BoxGeometry(pitWall.thickness, pitWall.height, pitWall.length))
  const pitWallMesh = new Mesh(pitWallGeo, concreteMat)
  pitWallMesh.position.set(pitWall.x, pitWall.height * 0.5, pitWall.z)
  pitWallMesh.rotation.y = pitWall.yaw
  group.add(pitWallMesh)

  // Timing tower / race control box
  const towerGroup = new Group()
  towerGroup.position.set(timingTower.x, 0, timingTower.z)
  towerGroup.rotation.y = timingTower.yaw
  const towerBodyGeo = trackGeo(new BoxGeometry(timingTower.width, timingTower.height, timingTower.depth))
  const towerTex = trackTex(createTowerTexture())
  const towerFrontMat = trackMat(new MeshBasicMaterial({ map: towerTex }))
  const towerMaterials = [darkSteelMat, darkSteelMat, roofMat, darkSteelMat, towerFrontMat, towerFrontMat]
  const towerMesh = new Mesh(towerBodyGeo, towerMaterials)
  towerMesh.position.set(0, timingTower.height * 0.5, 0)
  towerGroup.add(towerMesh)
  // Observation cap
  const towerCapGeo = trackGeo(new BoxGeometry(timingTower.width + 1.2, 0.7, timingTower.depth + 1.2))
  const towerCap = new Mesh(towerCapGeo, redAccentMat)
  towerCap.position.set(0, timingTower.height + 0.35, 0)
  towerGroup.add(towerCap)
  group.add(towerGroup)

  // Paddock canopy tents (instanced roofs + legs)
  const canopyGroup = new Group()
  if (canopyTents.length > 0) {
    const tentRoofGeo = trackGeo(new ConeGeometry(4.2, 1.8, 4))
    const tentRoofMat = trackMat(new MeshLambertMaterial({ color: 0xffffff }))
    const tentRoofs = new InstancedMesh(tentRoofGeo, tentRoofMat, canopyTents.length)
    const tentLegGeo = trackGeo(new CylinderGeometry(0.1, 0.1, 3.0, 5))
    const tentLegs = new InstancedMesh(tentLegGeo, lightSteelMat, canopyTents.length * 4)
    let legIdx = 0
    for (let i = 0; i < canopyTents.length; i++) {
      const ct = canopyTents[i]
      dummy.position.set(ct.x, 3.9, ct.z)
      dummy.rotation.set(0, ct.yaw + Math.PI * 0.25, 0)
      dummy.scale.set(1, 1, 1)
      dummy.updateMatrix()
      tentRoofs.setMatrixAt(i, dummy.matrix)
      tmpColor.setHex(ct.color)
      tentRoofs.setColorAt(i, tmpColor)

      const cosY = Math.cos(ct.yaw)
      const sinY = Math.sin(ct.yaw)
      for (const sx of [-2.4, 2.4]) {
        for (const sz of [-2.4, 2.4]) {
          dummy.position.set(ct.x + sx * cosY + sz * sinY, 1.5, ct.z - sx * sinY + sz * cosY)
          dummy.rotation.set(0, ct.yaw, 0)
          dummy.updateMatrix()
          tentLegs.setMatrixAt(legIdx++, dummy.matrix)
        }
      }
    }
    tentRoofs.instanceMatrix.needsUpdate = true
    if (tentRoofs.instanceColor) tentRoofs.instanceColor.needsUpdate = true
    tentLegs.instanceMatrix.needsUpdate = true
    canopyGroup.add(tentRoofs, tentLegs)
  }
  group.add(canopyGroup)

  // Kerbed pit-exit visual strip (strictly outside barrier on pit side)
  const exitStripGeo = trackGeo(new BoxGeometry(pitExitLine.width, 0.08, pitExitLine.length))
  const exitStrip = new Mesh(exitStripGeo, whiteMat)
  exitStrip.position.set(pitExitLine.x, 0.04, pitExitLine.z)
  exitStrip.rotation.y = pitExitLine.yaw
  group.add(exitStrip)

  // ---------------------------------------------------------------------------
  // 3. Overhead start/finish gantry with 5 functional red start lights
  // ---------------------------------------------------------------------------
  const sg = layout.startGantry
  const gantryGroup = new Group()
  gantryGroup.position.set(sg.x, 0, sg.z)
  gantryGroup.rotation.y = sg.yaw

  const gantryPillarGeo = trackGeo(new BoxGeometry(1.1, sg.height, 1.1))
  const leftP = new Mesh(gantryPillarGeo, darkSteelMat)
  leftP.position.set(-sg.pillarOffset, sg.height * 0.5, 0)
  const rightP = new Mesh(gantryPillarGeo, darkSteelMat)
  rightP.position.set(sg.pillarOffset, sg.height * 0.5, 0)
  gantryGroup.add(leftP, rightP)

  const trussBeamGeo = trackGeo(new BoxGeometry(sg.span + 1.2, 1.8, 1.4))
  const trussBeam = new Mesh(trussBeamGeo, darkSteelMat)
  trussBeam.position.set(0, sg.height - 0.5, 0)
  gantryGroup.add(trussBeam)

  // Banner facing both directions
  const bannerTex = trackTex(createGantryBannerTexture())
  const bannerMat = trackMat(new MeshBasicMaterial({ map: bannerTex }))
  const bannerGeo = trackGeo(new PlaneGeometry(sg.span - 2.0, 1.6))
  const bannerFront = new Mesh(bannerGeo, bannerMat)
  bannerFront.position.set(0, sg.height - 0.5, -0.72)
  bannerFront.rotation.y = Math.PI
  const bannerBack = new Mesh(bannerGeo, bannerMat)
  bannerBack.position.set(0, sg.height - 0.5, 0.72)
  gantryGroup.add(bannerFront, bannerBack)

  // Top red accent strip
  const topStripGeo = trackGeo(new BoxGeometry(sg.span + 1.3, 0.35, 1.45))
  const topStrip = new Mesh(topStripGeo, redAccentMat)
  topStrip.position.set(0, sg.height + 0.55, 0)
  gantryGroup.add(topStrip)

  // 5-light start gantry housing hanging below main beam (facing drivers approaching +Z)
  const lightBoxGeo = trackGeo(new BoxGeometry(8.6, 1.7, 0.9))
  const lightBox = new Mesh(lightBoxGeo, darkSteelMat)
  lightBox.position.set(0, sg.height - 2.35, 0)
  gantryGroup.add(lightBox)

  const startLightMaterials = []
  const lensGeo = trackGeo(new CylinderGeometry(0.42, 0.42, 0.14, 16))
  for (let i = 0; i < 5; i++) {
    const lx = -3.0 + i * 1.5
    const mat = trackMat(new MeshStandardMaterial({
      color: 0x2b0a0d,
      emissive: 0xe1062c,
      emissiveIntensity: 0.0,
      roughness: 0.2,
      metalness: 0.1,
    }))
    startLightMaterials.push(mat)

    // Mount lenses on both sides so camera sees lights from front or rear
    for (const zSide of [-0.46, 0.46]) {
      const lens = new Mesh(lensGeo, mat)
      lens.rotation.x = Math.PI * 0.5
      lens.position.set(lx, sg.height - 2.35, zSide)
      gantryGroup.add(lens)
    }
  }
  // Subtle GO green indicator bar underneath housing
  const goBarMat = trackMat(new MeshStandardMaterial({
    color: 0x0b2619,
    emissive: 0x16c784,
    emissiveIntensity: 0.0,
    roughness: 0.25,
  }))
  const goBarGeo = trackGeo(new BoxGeometry(7.6, 0.22, 0.96))
  const goBar = new Mesh(goBarGeo, goBarMat)
  goBar.position.set(0, sg.height - 3.3, 0)
  gantryGroup.add(goBar)

  group.add(gantryGroup)

  // ---------------------------------------------------------------------------
  // 4. Overhead fictional sponsor bridge arches
  // ---------------------------------------------------------------------------
  const bridgesGroup = new Group()
  for (let i = 0; i < layout.bridges.length; i++) {
    const br = layout.bridges[i]
    const bg = new Group()
    bg.position.set(br.x, 0, br.z)
    bg.rotation.y = br.yaw

    const pGeo = trackGeo(new BoxGeometry(1.0, br.clearanceY + 1.4, 1.0))
    const pL = new Mesh(pGeo, lightSteelMat)
    pL.position.set(-br.pillarOffset, (br.clearanceY + 1.4) * 0.5, 0)
    const pR = new Mesh(pGeo, lightSteelMat)
    pR.position.set(br.pillarOffset, (br.clearanceY + 1.4) * 0.5, 0)
    bg.add(pL, pR)

    const bGeo = trackGeo(new BoxGeometry(br.span + 1.0, 2.2, 1.2))
    const bMesh = new Mesh(bGeo, darkSteelMat)
    bMesh.position.set(0, br.clearanceY + 1.0, 0)
    bg.add(bMesh)

    const sTex = sponsorTextures.get(br.sponsor) ?? sponsorTextures.get('APEX')
    const sMat = trackMat(new MeshBasicMaterial({ map: sTex }))
    const faceGeo = trackGeo(new PlaneGeometry(br.span - 3.0, 1.85))
    const f1 = new Mesh(faceGeo, sMat)
    f1.position.set(0, br.clearanceY + 1.0, -0.62)
    f1.rotation.y = Math.PI
    const f2 = new Mesh(faceGeo, sMat)
    f2.position.set(0, br.clearanceY + 1.0, 0.62)
    bg.add(f1, f2)

    bridgesGroup.add(bg)
  }
  group.add(bridgesGroup)

  // ---------------------------------------------------------------------------
  // 5. Tire barrier stacks (red/white alternating, InstancedMesh)
  // ---------------------------------------------------------------------------
  const tireGeo = trackGeo(new CylinderGeometry(0.45, 0.45, 1.35, 8))
  const tireMat = trackMat(new MeshLambertMaterial({ color: 0xffffff }))
  const tireMesh = new InstancedMesh(tireGeo, tireMat, Math.max(1, layout.tireStacks.length * 2))
  const cRed = new Color(0xe1062c)
  const cWhite = new Color(0xf1f5f9)
  for (let i = 0; i < layout.tireStacks.length; i++) {
    const ts = layout.tireStacks[i]
    const cosY = Math.cos(ts.yaw)
    const sinY = Math.sin(ts.yaw)
    for (let s = 0; s < 2; s++) {
      const idx = i * 2 + s
      const offZ = (s - 0.5) * 0.95
      dummy.position.set(ts.x + offZ * sinY, 0.68, ts.z + offZ * cosY)
      dummy.rotation.set(0, ts.yaw, 0)
      dummy.scale.set(1, 1, 1)
      dummy.updateMatrix()
      tireMesh.setMatrixAt(idx, dummy.matrix)
      tireMesh.setColorAt(idx, (i + s) % 2 === 0 ? cRed : cWhite)
    }
  }
  tireMesh.count = layout.tireStacks.length * 2
  tireMesh.instanceMatrix.needsUpdate = true
  if (tireMesh.instanceColor) tireMesh.instanceColor.needsUpdate = true
  group.add(tireMesh)

  // ---------------------------------------------------------------------------
  // 6. Catch fencing panels (thin steel posts + semi-transparent dark mesh)
  // ---------------------------------------------------------------------------
  const fenceGeo = trackGeo(new BoxGeometry(0.08, 3.4, 9.2))
  const fenceMat = trackMat(new MeshBasicMaterial({
    color: 0x334155,
    transparent: true,
    opacity: 0.36,
    depthWrite: false,
  }))
  const fenceMesh = new InstancedMesh(fenceGeo, fenceMat, Math.max(1, layout.catchFencePanels.length))
  const fencePostGeo = trackGeo(new BoxGeometry(0.16, 3.7, 0.16))
  const fencePosts = new InstancedMesh(fencePostGeo, lightSteelMat, Math.max(1, layout.catchFencePanels.length))
  for (let i = 0; i < layout.catchFencePanels.length; i++) {
    const fp = layout.catchFencePanels[i]
    dummy.position.set(fp.x, 1.85, fp.z)
    dummy.rotation.set(0, fp.yaw, 0)
    dummy.scale.set(1, 1, 1)
    dummy.updateMatrix()
    fenceMesh.setMatrixAt(i, dummy.matrix)
    fencePosts.setMatrixAt(i, dummy.matrix)
  }
  fenceMesh.count = layout.catchFencePanels.length
  fencePosts.count = layout.catchFencePanels.length
  fenceMesh.instanceMatrix.needsUpdate = true
  fencePosts.instanceMatrix.needsUpdate = true
  group.add(fenceMesh, fencePosts)

  // ---------------------------------------------------------------------------
  // 7. Fictional sponsor ad boards (grouped by sponsor texture = 6 draw calls max)
  // ---------------------------------------------------------------------------
  const sponsorGroups = []
  const sponsorBoardGeo = trackGeo(new BoxGeometry(7.5, 1.8, 0.25))
  const bySponsor = new Map()
  for (let i = 0; i < FICTIONAL_SPONSORS.length; i++) bySponsor.set(FICTIONAL_SPONSORS[i], [])
  for (let i = 0; i < layout.sponsorBoards.length; i++) {
    const sb = layout.sponsorBoards[i]
    bySponsor.get(sb.sponsor)?.push(sb)
  }
  for (const [name, list] of bySponsor.entries()) {
    if (list.length === 0) continue
    const tex = sponsorTextures.get(name)
    const frontMat = trackMat(new MeshBasicMaterial({ map: tex }))
    const mats = [darkSteelMat, darkSteelMat, darkSteelMat, darkSteelMat, frontMat, frontMat]
    const mesh = new InstancedMesh(sponsorBoardGeo, mats, list.length)
    for (let i = 0; i < list.length; i++) {
      const sb = list[i]
      dummy.position.set(sb.x, 1.15, sb.z)
      dummy.rotation.set(0, sb.yaw, 0)
      dummy.scale.set(1, 1, 1)
      dummy.updateMatrix()
      mesh.setMatrixAt(i, dummy.matrix)
    }
    mesh.count = list.length
    mesh.instanceMatrix.needsUpdate = true
    group.add(mesh)
    sponsorGroups.push({ mesh, maxCount: list.length })
  }

  // ---------------------------------------------------------------------------
  // 8. Braking distance boards (150, 100, 50) using InstancedMesh + CanvasTexture
  // ---------------------------------------------------------------------------
  const brakingGroup = new Group()
  if (layout.brakingBoards.length > 0) {
    const brakeBoardGeo = trackGeo(new BoxGeometry(2.6, 1.6, 0.18))
    const brakePostGeo = trackGeo(new BoxGeometry(0.14, 1.6, 0.14))
    const brakePosts = new InstancedMesh(brakePostGeo, lightSteelMat, layout.brakingBoards.length)
    const byDist = new Map()
    for (let i = 0; i < BRAKING_DISTANCES.length; i++) {
      byDist.set(String(BRAKING_DISTANCES[i]), [])
    }
    for (let i = 0; i < layout.brakingBoards.length; i++) {
      const bb = layout.brakingBoards[i]
      byDist.get(bb.label)?.push(bb)
      dummy.position.set(bb.x, 0.8, bb.z)
      dummy.rotation.set(0, bb.yaw, 0)
      dummy.scale.set(1, 1, 1)
      dummy.updateMatrix()
      brakePosts.setMatrixAt(i, dummy.matrix)
    }
    brakePosts.instanceMatrix.needsUpdate = true
    brakingGroup.add(brakePosts)

    for (const [label, list] of byDist.entries()) {
      if (list.length === 0) continue
      const tex = trackTex(createBrakingTexture(label))
      const frontMat = trackMat(new MeshBasicMaterial({ map: tex }))
      const mesh = new InstancedMesh(brakeBoardGeo, [darkSteelMat, darkSteelMat, darkSteelMat, darkSteelMat, frontMat, frontMat], list.length)
      for (let i = 0; i < list.length; i++) {
        const bb = list[i]
        dummy.position.set(bb.x, 2.0, bb.z)
        dummy.rotation.set(0, bb.yaw, 0)
        dummy.scale.set(1, 1, 1)
        dummy.updateMatrix()
        mesh.setMatrixAt(i, dummy.matrix)
      }
      mesh.instanceMatrix.needsUpdate = true
      brakingGroup.add(mesh)
    }
  }
  group.add(brakingGroup)

  // ---------------------------------------------------------------------------
  // 9. Marshal posts with small flag accents (InstancedMesh)
  // ---------------------------------------------------------------------------
  const marshalGroup = new Group()
  if (layout.marshalPosts.length > 0) {
    const boothGeo = trackGeo(new BoxGeometry(2.0, 2.2, 1.8))
    const flagPoleGeo = trackGeo(new CylinderGeometry(0.04, 0.04, 2.0, 5))
    const flagGeo = trackGeo(new PlaneGeometry(0.9, 0.55))
    const flagMat = trackMat(new MeshBasicMaterial({ color: 0xffffff, side: 2 }))
    const booths = new InstancedMesh(boothGeo, whiteMat, layout.marshalPosts.length)
    const fPoles = new InstancedMesh(flagPoleGeo, lightSteelMat, layout.marshalPosts.length)
    const flags = new InstancedMesh(flagGeo, flagMat, layout.marshalPosts.length)

    for (let i = 0; i < layout.marshalPosts.length; i++) {
      const mp = layout.marshalPosts[i]
      const cosY = Math.cos(mp.yaw)
      const sinY = Math.sin(mp.yaw)

      dummy.position.set(mp.x, 1.1, mp.z)
      dummy.rotation.set(0, mp.yaw, 0)
      dummy.scale.set(1, 1, 1)
      dummy.updateMatrix()
      booths.setMatrixAt(i, dummy.matrix)

      dummy.position.set(mp.x + 1.15 * cosY + 0.6 * sinY, 2.2, mp.z - 1.15 * sinY + 0.6 * cosY)
      dummy.updateMatrix()
      fPoles.setMatrixAt(i, dummy.matrix)

      dummy.position.set(mp.x + 1.6 * cosY + 0.6 * sinY, 2.95, mp.z - 1.6 * sinY + 0.6 * cosY)
      dummy.updateMatrix()
      flags.setMatrixAt(i, dummy.matrix)
      tmpColor.setHex(mp.flagColor)
      flags.setColorAt(i, tmpColor)
    }
    booths.instanceMatrix.needsUpdate = true
    fPoles.instanceMatrix.needsUpdate = true
    flags.instanceMatrix.needsUpdate = true
    if (flags.instanceColor) flags.instanceColor.needsUpdate = true
    marshalGroup.add(booths, fPoles, flags)
  }
  group.add(marshalGroup)

  // ---------------------------------------------------------------------------
  // 10. Taller trackside floodlights (InstancedMesh poles + heads)
  // ---------------------------------------------------------------------------
  const flPoleGeo = trackGeo(new CylinderGeometry(0.18, 0.28, 12.5, 6))
  const flHeadGeo = trackGeo(new BoxGeometry(1.9, 0.55, 0.9))
  const flHeadMat = trackMat(new MeshBasicMaterial({ color: 0xfef9c3 }))
  const flPoles = new InstancedMesh(flPoleGeo, lightSteelMat, Math.max(1, layout.floodlights.length))
  const flHeads = new InstancedMesh(flHeadGeo, flHeadMat, Math.max(1, layout.floodlights.length))
  for (let i = 0; i < layout.floodlights.length; i++) {
    const fl = layout.floodlights[i]
    dummy.position.set(fl.x, 6.25, fl.z)
    dummy.rotation.set(0, fl.yaw, 0)
    dummy.scale.set(1, 1, 1)
    dummy.updateMatrix()
    flPoles.setMatrixAt(i, dummy.matrix)

    dummy.position.set(fl.x, 12.6, fl.z)
    dummy.updateMatrix()
    flHeads.setMatrixAt(i, dummy.matrix)
  }
  flPoles.count = layout.floodlights.length
  flHeads.count = layout.floodlights.length
  flPoles.instanceMatrix.needsUpdate = true
  flHeads.instanceMatrix.needsUpdate = true
  group.add(flPoles, flHeads)

  // ---------------------------------------------------------------------------
  // Quality tier scaling (zero allocations, zero geometry rebuilds)
  // ---------------------------------------------------------------------------
  const applyQuality = (tier) => {
    const d = getAtmosphereDensity(tier)
    spectatorMesh.count = Math.max(0, Math.round(spectatorPositions.length * d.spectatorScale))
    tireMesh.count = d.tireStacks
      ? Math.max(0, Math.round(layout.tireStacks.length * d.tireStackScale) * 2)
      : 0
    fenceMesh.visible = d.catchFencing
    fencePosts.visible = d.catchFencing
    brakingGroup.visible = d.brakingBoards
    marshalGroup.visible = d.marshalPosts && d.marshalFlags
    bridgesGroup.visible = d.bridges
    canopyGroup.visible = d.canopyTents

    const flCount = d.floodlights
      ? Math.max(0, Math.round(layout.floodlights.length * d.floodlightScale))
      : 0
    flPoles.count = flCount
    flHeads.count = flCount

    for (let i = 0; i < sponsorGroups.length; i++) {
      const sgEntry = sponsorGroups[i]
      sgEntry.mesh.count = d.sponsorBoards
        ? Math.max(0, Math.round(sgEntry.maxCount * d.sponsorScale))
        : 0
    }
  }
  applyQuality(options.qualityTier ?? 'medium')

  // ---------------------------------------------------------------------------
  // Start lights sync (cached ints -> zero per-frame allocations)
  // ---------------------------------------------------------------------------
  let lastLitCount = -1
  let lastGoActive = null
  const lightStateScratch = { litCount: 0, goActive: false, phase: 'idle' }
  const updateStartLights = (raceState) => {
    const st = computeStartLightsState(raceState, 3, lightStateScratch)
    if (st.litCount === lastLitCount && st.goActive === lastGoActive) return
    lastLitCount = st.litCount
    lastGoActive = st.goActive

    for (let i = 0; i < 5; i++) {
      const on = i < st.litCount
      const mat = startLightMaterials[i]
      mat.color.setHex(on ? 0xff1e3c : 0x2b0a0d)
      mat.emissiveIntensity = on ? 2.4 : 0.0
    }
    goBarMat.color.setHex(st.goActive ? 0x16c784 : 0x0b2619)
    goBarMat.emissiveIntensity = st.goActive ? 2.0 : 0.0
  }
  updateStartLights(null)

  return {
    group,
    layout,
    applyQuality,
    updateStartLights,
    dispose() {
      for (let i = 0; i < geometries.length; i++) geometries[i].dispose()
      for (let i = 0; i < materials.length; i++) materials[i].dispose()
      for (let i = 0; i < textures.length; i++) textures[i].dispose()
      geometries.length = 0
      materials.length = 0
      textures.length = 0
    },
  }
}
