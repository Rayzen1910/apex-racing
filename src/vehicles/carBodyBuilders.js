// Procedural 3D body builders for garage car classes: gt_sport, prototype, muscle_coupe, hyper_ev.
// Reuses shared PBR materials, carbon weave, number decals, brake LEDs, and active aero flap hooks.
import {
  BoxGeometry,
  CylinderGeometry,
  ExtrudeGeometry,
  PlaneGeometry,
  Shape,
} from 'three'
import { BODY_TYPES } from './carCatalog.js'

const bodyGeoCache = new Map()

function makeFenderArchGeo(width = 0.22, radius = 0.41, length = 0.94) {
  const shape = new Shape()
  const halfL = length * 0.5
  shape.moveTo(-halfL, -0.08)
  shape.lineTo(halfL, -0.08)
  shape.lineTo(halfL * 0.92, radius * 0.52)
  shape.quadraticCurveTo(0, radius * 0.98, -halfL * 0.92, radius * 0.52)
  shape.closePath()
  const geo = new ExtrudeGeometry(shape, {
    depth: width,
    bevelEnabled: true,
    bevelThickness: 0.018,
    bevelSize: 0.015,
    bevelSegments: 3,
    curveSegments: 10,
  })
  geo.center()
  geo.rotateY(-Math.PI / 2)
  geo.computeVertexNormals()
  return geo
}

function makeRearSpoilerEndplateGeo(h = 0.36, len = 0.42) {
  const s = new Shape()
  s.moveTo(-len * 0.5, -h * 0.5)
  s.lineTo(len * 0.36, -h * 0.5)
  s.quadraticCurveTo(len * 0.52, -h * 0.1, len * 0.4, h * 0.5)
  s.lineTo(-len * 0.34, h * 0.5)
  s.quadraticCurveTo(-len * 0.54, h * 0.12, -len * 0.5, -h * 0.5)
  const geo = new ExtrudeGeometry(s, {
    depth: 0.026,
    bevelEnabled: true,
    bevelThickness: 0.005,
    bevelSize: 0.005,
    bevelSegments: 2,
    curveSegments: 8,
  })
  geo.center()
  geo.rotateY(-Math.PI / 2)
  geo.computeVertexNormals()
  return geo
}

function makeSideFinGeo(len = 1.15, h = 0.24) {
  const s = new Shape()
  s.moveTo(-len * 0.5, -h * 0.25)
  s.lineTo(len * 0.5, -h * 0.25)
  s.lineTo(len * 0.42, h * 0.72)
  s.quadraticCurveTo(0, h * 0.56, -len * 0.5, h * 0.18)
  s.closePath()
  const geo = new ExtrudeGeometry(s, {
    depth: 0.02,
    bevelEnabled: true,
    bevelThickness: 0.004,
    bevelSize: 0.004,
    bevelSegments: 2,
    curveSegments: 6,
  })
  geo.center()
  geo.rotateY(-Math.PI / 2)
  geo.computeVertexNormals()
  return geo
}

function buildBodyGeos(bodyType, loft) {
  const list = []
  const reg = (g) => { list.push(g); return g }

  if (bodyType === BODY_TYPES.GT_SPORT) {
    return {
      list,
      hull: reg(loft([
        { z: -2.20, cx: 0, cy: 0.12, rx: 0.88, ry: 0.28, exp: 0.55 },
        { z: -1.68, cx: 0, cy: 0.14, rx: 0.96, ry: 0.31, exp: 0.52 },
        { z: -0.75, cx: 0, cy: 0.13, rx: 0.93, ry: 0.29, exp: 0.52 },
        { z: 0.55, cx: 0, cy: 0.12, rx: 0.91, ry: 0.28, exp: 0.55 },
        { z: 1.55, cx: 0, cy: 0.09, rx: 0.93, ry: 0.26, exp: 0.58 },
        { z: 2.18, cx: 0, cy: 0.03, rx: 0.80, ry: 0.19, exp: 0.65 },
        { z: 2.38, cx: 0, cy: -0.02, rx: 0.56, ry: 0.10, exp: 0.78 },
      ], 16)),
      cabin: reg(loft([
        { z: -1.18, cx: 0, cy: 0.44, rx: 0.54, ry: 0.12, exp: 0.68 },
        { z: -0.68, cx: 0, cy: 0.52, rx: 0.62, ry: 0.23, exp: 0.62 },
        { z: 0.05, cx: 0, cy: 0.53, rx: 0.64, ry: 0.24, exp: 0.60 },
        { z: 0.58, cx: 0, cy: 0.45, rx: 0.60, ry: 0.19, exp: 0.62 },
        { z: 0.92, cx: 0, cy: 0.34, rx: 0.52, ry: 0.08, exp: 0.72 },
      ], 14)),
      roofCap: reg(new BoxGeometry(0.92, 0.06, 0.94)),
      hoodPanel: reg(new BoxGeometry(1.16, 0.04, 1.18)),
      rearDeck: reg(new BoxGeometry(1.24, 0.06, 0.82)),
      arch: reg(makeFenderArchGeo(0.24, 0.43, 0.98)),
      splitter: reg(new BoxGeometry(1.88, 0.042, 0.48)),
      sideSkirt: reg(new BoxGeometry(0.14, 0.08, 2.28)),
      sideVent: reg(new BoxGeometry(0.06, 0.18, 0.52)),
      grille: reg(new BoxGeometry(1.06, 0.14, 0.08)),
      headlight: reg(new BoxGeometry(0.32, 0.065, 0.14)),
      tailBar: reg(new BoxGeometry(1.52, 0.065, 0.05)),
      diffuser: reg(new BoxGeometry(1.36, 0.14, 0.34)),
      strake: reg(new BoxGeometry(0.025, 0.16, 0.36)),
      exhaust: reg(new CylinderGeometry(0.058, 0.062, 0.24, 12).rotateX(Math.PI / 2)),
      wingMain: reg(new BoxGeometry(1.78, 0.036, 0.32)),
      wingFlap: reg(new BoxGeometry(1.76, 0.028, 0.18)),
      wingEndplate: reg(makeRearSpoilerEndplateGeo(0.32, 0.44)),
      wingPylon: reg(new BoxGeometry(0.04, 0.42, 0.18)),
      stripe: reg(new BoxGeometry(0.16, 0.016, 3.85)),
      hoodDecal: reg(new PlaneGeometry(0.46, 0.23)),
      doorDecal: reg(new PlaneGeometry(0.68, 0.24)),
      brakeLed: reg(new BoxGeometry(0.22, 0.08, 0.05)),
    }
  }

  if (bodyType === BODY_TYPES.PROTOTYPE) {
    return {
      list,
      tub: reg(loft([
        { z: -2.26, cx: 0, cy: 0.10, rx: 0.52, ry: 0.24, exp: 0.65 },
        { z: -1.55, cx: 0, cy: 0.12, rx: 0.68, ry: 0.27, exp: 0.58 },
        { z: -0.35, cx: 0, cy: 0.11, rx: 0.88, ry: 0.25, exp: 0.52 },
        { z: 0.85, cx: 0, cy: 0.10, rx: 0.82, ry: 0.24, exp: 0.56 },
        { z: 1.95, cx: 0, cy: 0.05, rx: 0.54, ry: 0.18, exp: 0.68 },
        { z: 2.42, cx: 0, cy: -0.02, rx: 0.34, ry: 0.09, exp: 0.80 },
      ], 16)),
      pontoon: reg(loft([
        { z: -2.18, cx: 0, cy: 0.12, rx: 0.30, ry: 0.26, exp: 0.56 },
        { z: -1.62, cx: 0, cy: 0.16, rx: 0.32, ry: 0.31, exp: 0.50 },
        { z: -0.80, cx: 0, cy: 0.12, rx: 0.26, ry: 0.24, exp: 0.58 },
        { z: 0.55, cx: 0, cy: 0.12, rx: 0.26, ry: 0.24, exp: 0.58 },
        { z: 1.62, cx: 0, cy: 0.15, rx: 0.31, ry: 0.29, exp: 0.52 },
        { z: 2.18, cx: 0, cy: 0.08, rx: 0.24, ry: 0.19, exp: 0.62 },
        { z: 2.38, cx: 0, cy: 0.01, rx: 0.14, ry: 0.09, exp: 0.78 },
      ], 12)),
      canopy: reg(loft([
        { z: -1.02, cx: 0, cy: 0.42, rx: 0.40, ry: 0.15, exp: 0.78 },
        { z: -0.42, cx: 0, cy: 0.47, rx: 0.46, ry: 0.25, exp: 0.74 },
        { z: 0.28, cx: 0, cy: 0.47, rx: 0.45, ry: 0.25, exp: 0.74 },
        { z: 0.86, cx: 0, cy: 0.36, rx: 0.38, ry: 0.17, exp: 0.78 },
        { z: 1.18, cx: 0, cy: 0.25, rx: 0.28, ry: 0.06, exp: 0.85 },
      ], 14)),
      spine: reg(loft([
        { z: -1.96, cx: 0, cy: 0.22, rx: 0.20, ry: 0.14, exp: 0.78 },
        { z: -1.12, cx: 0, cy: 0.35, rx: 0.28, ry: 0.22, exp: 0.70 },
        { z: -0.35, cx: 0, cy: 0.40, rx: 0.32, ry: 0.22, exp: 0.68 },
      ], 12)),
      sharkFin: reg(makeSideFinGeo(1.42, 0.34)),
      roofScoop: reg(new BoxGeometry(0.24, 0.14, 0.38)),
      splitter: reg(new BoxGeometry(1.96, 0.036, 0.56)),
      rearFloor: reg(new BoxGeometry(1.76, 0.04, 1.35)),
      headlight: reg(new BoxGeometry(0.22, 0.058, 0.12)),
      tailBlade: reg(new BoxGeometry(0.05, 0.22, 0.14)),
      wingMain: reg(new BoxGeometry(1.92, 0.034, 0.34)),
      wingFlap: reg(new BoxGeometry(1.90, 0.028, 0.18)),
      wingEndplate: reg(makeRearSpoilerEndplateGeo(0.46, 0.56)),
      wingPylon: reg(new BoxGeometry(0.036, 0.46, 0.22)),
      diffuser: reg(new BoxGeometry(1.48, 0.14, 0.38)),
      strake: reg(new BoxGeometry(0.024, 0.18, 0.42)),
      exhaust: reg(new CylinderGeometry(0.05, 0.054, 0.22, 12).rotateX(Math.PI / 2)),
      stripe: reg(new BoxGeometry(0.18, 0.016, 4.1)),
      hoodDecal: reg(new PlaneGeometry(0.42, 0.21)),
      doorDecal: reg(new PlaneGeometry(0.68, 0.22)),
      brakeLed: reg(new BoxGeometry(0.18, 0.10, 0.04)),
    }
  }

  if (bodyType === BODY_TYPES.MUSCLE_COUPE) {
    return {
      list,
      hull: reg(loft([
        { z: -2.20, cx: 0, cy: 0.14, rx: 0.94, ry: 0.30, exp: 0.38 },
        { z: -1.42, cx: 0, cy: 0.16, rx: 0.98, ry: 0.31, exp: 0.36 },
        { z: -0.40, cx: 0, cy: 0.15, rx: 0.96, ry: 0.30, exp: 0.38 },
        { z: 0.72, cx: 0, cy: 0.16, rx: 0.96, ry: 0.31, exp: 0.38 },
        { z: 1.65, cx: 0, cy: 0.14, rx: 0.97, ry: 0.30, exp: 0.40 },
        { z: 2.26, cx: 0, cy: 0.10, rx: 0.88, ry: 0.25, exp: 0.42 },
      ], 16)),
      cabin: reg(loft([
        { z: -1.36, cx: 0, cy: 0.46, rx: 0.60, ry: 0.10, exp: 0.50 },
        { z: -0.82, cx: 0, cy: 0.55, rx: 0.66, ry: 0.25, exp: 0.46 },
        { z: -0.05, cx: 0, cy: 0.56, rx: 0.68, ry: 0.26, exp: 0.46 },
        { z: 0.46, cx: 0, cy: 0.50, rx: 0.66, ry: 0.22, exp: 0.48 },
        { z: 0.76, cx: 0, cy: 0.38, rx: 0.60, ry: 0.08, exp: 0.56 },
      ], 14)),
      roofCap: reg(new BoxGeometry(1.06, 0.06, 0.96)),
      hoodBulge: reg(new BoxGeometry(0.76, 0.09, 1.38)),
      hoodScoop: reg(new BoxGeometry(0.46, 0.08, 0.24)),
      arch: reg(makeFenderArchGeo(0.26, 0.45, 1.02)),
      chinSplitter: reg(new BoxGeometry(1.86, 0.045, 0.38)),
      grille: reg(new BoxGeometry(1.26, 0.19, 0.09)),
      headlight: reg(new CylinderGeometry(0.068, 0.068, 0.08, 12).rotateX(Math.PI / 2)),
      tailPanel: reg(new BoxGeometry(1.66, 0.16, 0.06)),
      tailBlock: reg(new BoxGeometry(0.16, 0.11, 0.05)),
      diffuser: reg(new BoxGeometry(1.42, 0.13, 0.30)),
      exhaust: reg(new CylinderGeometry(0.064, 0.068, 0.28, 12).rotateX(Math.PI / 2)),
      ducktail: reg(new BoxGeometry(1.66, 0.12, 0.14)),
      wingMain: reg(new BoxGeometry(1.62, 0.032, 0.26)),
      wingFlap: reg(new BoxGeometry(1.60, 0.026, 0.14)),
      wingEndplate: reg(makeRearSpoilerEndplateGeo(0.24, 0.34)),
      wingPylon: reg(new BoxGeometry(0.048, 0.28, 0.16)),
      stripe: reg(new BoxGeometry(0.18, 0.018, 4.30)),
      hoodDecal: reg(new PlaneGeometry(0.46, 0.23)),
      doorDecal: reg(new PlaneGeometry(0.72, 0.26)),
      brakeLed: reg(new BoxGeometry(0.28, 0.07, 0.05)),
    }
  }

  // BODY_TYPES.HYPER_EV
  return {
    list,
    hull: reg(loft([
      { z: -2.26, cx: 0, cy: 0.11, rx: 0.90, ry: 0.24, exp: 0.56 },
      { z: -1.62, cx: 0, cy: 0.13, rx: 0.98, ry: 0.27, exp: 0.50 },
      { z: -0.45, cx: 0, cy: 0.10, rx: 0.94, ry: 0.23, exp: 0.54 },
      { z: 0.85, cx: 0, cy: 0.08, rx: 0.92, ry: 0.22, exp: 0.58 },
      { z: 1.72, cx: 0, cy: 0.06, rx: 0.95, ry: 0.21, exp: 0.56 },
      { z: 2.28, cx: 0, cy: 0.00, rx: 0.78, ry: 0.12, exp: 0.68 },
      { z: 2.46, cx: 0, cy: -0.04, rx: 0.52, ry: 0.05, exp: 0.82 },
    ], 16)),
    canopy: reg(loft([
      { z: -1.04, cx: 0, cy: 0.36, rx: 0.52, ry: 0.10, exp: 0.76 },
      { z: -0.40, cx: 0, cy: 0.42, rx: 0.60, ry: 0.22, exp: 0.70 },
      { z: 0.32, cx: 0, cy: 0.41, rx: 0.58, ry: 0.21, exp: 0.72 },
      { z: 0.92, cx: 0, cy: 0.30, rx: 0.48, ry: 0.12, exp: 0.78 },
      { z: 1.24, cx: 0, cy: 0.20, rx: 0.34, ry: 0.04, exp: 0.88 },
    ], 14)),
    spine: reg(new BoxGeometry(0.18, 0.07, 1.85)),
    arch: reg(makeFenderArchGeo(0.24, 0.40, 0.96)),
    splitter: reg(new BoxGeometry(1.90, 0.036, 0.52)),
    sideBlade: reg(new BoxGeometry(0.05, 0.09, 1.56)),
    frontLightbar: reg(new BoxGeometry(1.52, 0.036, 0.06)),
    tailLightbar: reg(new BoxGeometry(1.74, 0.042, 0.06)),
    evBlade: reg(new BoxGeometry(0.032, 0.26, 0.38)),
    diffuser: reg(new BoxGeometry(1.48, 0.15, 0.38)),
    strake: reg(new BoxGeometry(0.024, 0.18, 0.42)),
    wingMain: reg(new BoxGeometry(1.80, 0.030, 0.28)),
    wingFlap: reg(new BoxGeometry(1.78, 0.024, 0.16)),
    wingPylon: reg(new BoxGeometry(0.036, 0.32, 0.22)),
    stripe: reg(new BoxGeometry(0.14, 0.016, 4.10)),
    hoodDecal: reg(new PlaneGeometry(0.42, 0.21)),
    doorDecal: reg(new PlaneGeometry(0.68, 0.22)),
    brakeLed: reg(new BoxGeometry(0.38, 0.06, 0.05)),
  }
}

export function acquireBodyGeos(bodyType, loft) {
  let entry = bodyGeoCache.get(bodyType)
  if (!entry) {
    entry = { geos: buildBodyGeos(bodyType, loft), refs: 0 }
    bodyGeoCache.set(bodyType, entry)
  }
  entry.refs++
  return entry
}

export function releaseBodyGeos(bodyType) {
  const entry = bodyGeoCache.get(bodyType)
  if (!entry) return
  entry.refs--
  if (entry.refs <= 0) {
    for (let i = 0; i < entry.geos.list.length; i++) entry.geos.list[i].dispose()
    entry.geos.list.length = 0
    bodyGeoCache.delete(bodyType)
  }
}

export function buildNonFormulaBody({ bodyType, bg, mats, add, parent, cfg }) {
  const { primaryMat, accentMat, carbonMat, darkIntakeMat, titaniumMat, glassMat, headlightMat, tailLightMat, evGlowMat, brakeLightMat, decalMat } = mats
  const stripes = []
  const dualTones = []
  const regStripe = (m) => { stripes.push(m); return m }
  const regDual = (m) => { dualTones.push(m); return m }

  let aeroRearFlap = null
  let aeroFrontFlap1 = null
  let aeroFrontFlap2 = null
  let detachTarget = null

  const rearX = cfg.axleZ ?? 1.7

  if (bodyType === BODY_TYPES.GT_SPORT) {
    add(bg.hull, primaryMat, 0, 0.02, 0, parent)
    add(bg.cabin, glassMat, 0, 0.0, 0, parent, { cast: true, receive: true })
    regDual(add(bg.roofCap, primaryMat, 0, 0.72, -0.32, parent))
    regDual(add(bg.hoodPanel, primaryMat, 0, 0.34, 1.38, parent)).rotation.x = 0.08
    regDual(add(bg.rearDeck, primaryMat, 0, 0.38, -1.68, parent))
    for (const s of [-1, 1]) {
      add(bg.arch, primaryMat, s * 0.85, 0.04, rearX, parent)
      add(bg.arch, primaryMat, s * 0.87, 0.05, -rearX, parent)
      add(bg.sideSkirt, carbonMat, s * 0.90, -0.11, 0.0, parent)
      add(bg.sideVent, darkIntakeMat, s * 0.93, 0.14, 0.86, parent, { cast: false, receive: false })
      add(bg.headlight, headlightMat, s * 0.58, 0.16, 2.24, parent, { cast: false, receive: false })
      add(bg.exhaust, titaniumMat, s * 0.32, -0.02, -2.20, parent)
      add(bg.wingEndplate, primaryMat, s * 0.90, 0.62, -2.02, parent)
      add(bg.wingPylon, carbonMat, s * 0.38, 0.44, -1.96, parent)
    }
    add(bg.splitter, carbonMat, 0, -0.13, 2.20, parent)
    add(bg.grille, darkIntakeMat, 0, 0.02, 2.34, parent, { cast: false, receive: false })
    add(bg.tailBar, tailLightMat, 0, 0.24, -2.21, parent, { cast: false, receive: false })
    add(bg.diffuser, carbonMat, 0, -0.08, -2.08, parent)
    for (const dx of [-0.52, -0.26, 0, 0.26, 0.52]) {
      add(bg.strake, carbonMat, dx, -0.08, -2.10, parent)
    }
    detachTarget = add(bg.wingMain, carbonMat, 0, 0.64, -2.00, parent)
    aeroRearFlap = add(bg.wingFlap, accentMat, 0, 0.72, -2.08, parent)
    aeroRearFlap.rotation.x = 0.28
    add(bg.brakeLed, brakeLightMat, 0, 0.10, -2.23, parent, { cast: false, receive: false })

    for (const sx of [-0.14, 0.14]) {
      regStripe(add(bg.stripe, accentMat, sx, 0.37, 0.06, parent, { cast: false, receive: true }))
    }
    if (decalMat) {
      const hd = add(bg.hoodDecal, decalMat, 0, 0.39, 1.44, parent, { cast: false, receive: true })
      hd.rotation.order = 'YXZ'
      hd.rotation.x = -Math.PI / 2 + 0.09
      const ld = add(bg.doorDecal, decalMat, 0.94, 0.18, 0.0, parent, { cast: false, receive: true })
      ld.rotation.y = Math.PI / 2
      const rd = add(bg.doorDecal, decalMat, -0.94, 0.18, 0.0, parent, { cast: false, receive: true })
      rd.rotation.y = -Math.PI / 2
    }
  } else if (bodyType === BODY_TYPES.PROTOTYPE) {
    add(bg.tub, primaryMat, 0, 0.02, 0, parent)
    add(bg.canopy, glassMat, 0, 0.02, 0, parent)
    regDual(add(bg.spine, primaryMat, 0, 0.02, 0, parent))
    add(bg.sharkFin, accentMat, 0, 0.44, -1.24, parent)
    add(bg.roofScoop, carbonMat, 0, 0.69, -0.44, parent)
    for (const s of [-1, 1]) {
      const pMesh = add(bg.pontoon, primaryMat, s * 0.72, 0.03, 0, parent)
      regDual(pMesh)
      add(bg.headlight, headlightMat, s * 0.72, 0.18, 2.26, parent, { cast: false, receive: false })
      add(bg.tailBlade, tailLightMat, s * 0.88, 0.18, -2.18, parent, { cast: false, receive: false })
      add(bg.exhaust, titaniumMat, s * 0.18, 0.08, -2.18, parent)
      add(bg.wingEndplate, primaryMat, s * 0.97, 0.48, -2.16, parent)
      add(bg.wingPylon, carbonMat, s * 0.30, 0.36, -2.06, parent)
    }
    add(bg.splitter, carbonMat, 0, -0.14, 2.22, parent)
    add(bg.rearFloor, carbonMat, 0, -0.14, -1.48, parent)
    add(bg.diffuser, carbonMat, 0, -0.07, -2.10, parent)
    for (const dx of [-0.56, -0.28, 0, 0.28, 0.56]) {
      add(bg.strake, carbonMat, dx, -0.06, -2.12, parent)
    }
    detachTarget = add(bg.wingMain, carbonMat, 0, 0.56, -2.12, parent)
    aeroRearFlap = add(bg.wingFlap, accentMat, 0, 0.66, -2.22, parent)
    aeroRearFlap.rotation.x = 0.34
    add(bg.brakeLed, brakeLightMat, 0, 0.08, -2.27, parent, { cast: false, receive: false })

    regStripe(add(bg.stripe, accentMat, 0, 0.30, 0.08, parent, { cast: false, receive: true }))
    if (decalMat) {
      const hd = add(bg.hoodDecal, decalMat, 0, 0.32, 1.56, parent, { cast: false, receive: true })
      hd.rotation.order = 'YXZ'
      hd.rotation.x = -Math.PI / 2 + 0.14
      const ld = add(bg.doorDecal, decalMat, 0.90, 0.19, 0.05, parent, { cast: false, receive: true })
      ld.rotation.y = Math.PI / 2
      const rd = add(bg.doorDecal, decalMat, -0.90, 0.19, 0.05, parent, { cast: false, receive: true })
      rd.rotation.y = -Math.PI / 2
    }
  } else if (bodyType === BODY_TYPES.MUSCLE_COUPE) {
    add(bg.hull, primaryMat, 0, 0.03, 0, parent)
    add(bg.cabin, glassMat, 0, 0.0, 0, parent)
    regDual(add(bg.roofCap, primaryMat, 0, 0.77, -0.34, parent))
    regDual(add(bg.hoodBulge, primaryMat, 0, 0.44, 1.38, parent))
    add(bg.hoodScoop, carbonMat, 0, 0.49, 0.98, parent)
    for (const s of [-1, 1]) {
      add(bg.arch, primaryMat, s * 0.87, 0.05, rearX, parent)
      add(bg.arch, primaryMat, s * 0.89, 0.06, -rearX, parent)
      for (const hx of [0.56, 0.72]) {
        add(bg.headlight, headlightMat, s * hx, 0.22, 2.24, parent, { cast: false, receive: false })
      }
      for (const tx of [0.40, 0.62]) {
        add(bg.tailBlock, tailLightMat, s * tx, 0.24, -2.23, parent, { cast: false, receive: false })
      }
      add(bg.exhaust, titaniumMat, s * 0.42, -0.02, -2.18, parent)
      add(bg.wingEndplate, primaryMat, s * 0.82, 0.56, -2.02, parent)
      add(bg.wingPylon, carbonMat, s * 0.46, 0.42, -1.98, parent)
    }
    add(bg.chinSplitter, carbonMat, 0, -0.11, 2.16, parent)
    add(bg.grille, darkIntakeMat, 0, 0.16, 2.24, parent, { cast: false, receive: false })
    add(bg.tailPanel, darkIntakeMat, 0, 0.24, -2.21, parent, { cast: false, receive: false })
    add(bg.diffuser, carbonMat, 0, -0.07, -2.08, parent)
    add(bg.ducktail, accentMat, 0, 0.42, -2.14, parent)
    detachTarget = add(bg.wingMain, carbonMat, 0, 0.56, -2.02, parent)
    aeroRearFlap = add(bg.wingFlap, accentMat, 0, 0.63, -2.08, parent)
    aeroRearFlap.rotation.x = 0.24
    add(bg.brakeLed, brakeLightMat, 0, 0.10, -2.22, parent, { cast: false, receive: false })

    for (const sx of [-0.18, 0.18]) {
      regStripe(add(bg.stripe, accentMat, sx, 0.49, 0.04, parent, { cast: false, receive: true }))
    }
    if (decalMat) {
      const hd = add(bg.hoodDecal, decalMat, 0, 0.50, 1.56, parent, { cast: false, receive: true })
      hd.rotation.order = 'YXZ'
      hd.rotation.x = -Math.PI / 2 + 0.02
      const ld = add(bg.doorDecal, decalMat, 0.98, 0.20, -0.04, parent, { cast: false, receive: true })
      ld.rotation.y = Math.PI / 2
      const rd = add(bg.doorDecal, decalMat, -0.98, 0.20, -0.04, parent, { cast: false, receive: true })
      rd.rotation.y = -Math.PI / 2
    }
  } else {
    // BODY_TYPES.HYPER_EV
    add(bg.hull, primaryMat, 0, 0.02, 0, parent)
    add(bg.canopy, glassMat, 0, 0.02, 0, parent)
    regDual(add(bg.spine, evGlowMat, 0, 0.58, -0.58, parent))
    for (const s of [-1, 1]) {
      add(bg.arch, primaryMat, s * 0.85, 0.03, rearX, parent)
      add(bg.arch, primaryMat, s * 0.88, 0.05, -rearX, parent)
      add(bg.sideBlade, evGlowMat, s * 0.94, 0.08, -0.08, parent, { cast: false, receive: false })
      add(bg.evBlade, evGlowMat, s * 0.84, 0.34, -2.02, parent)
      add(bg.wingPylon, carbonMat, s * 0.48, 0.38, -2.06, parent)
    }
    add(bg.splitter, carbonMat, 0, -0.14, 2.24, parent)
    add(bg.frontLightbar, headlightMat, 0, 0.08, 2.38, parent, { cast: false, receive: false })
    add(bg.tailLightbar, tailLightMat, 0, 0.22, -2.26, parent, { cast: false, receive: false })
    add(bg.diffuser, carbonMat, 0, -0.08, -2.10, parent)
    for (const dx of [-0.56, -0.28, 0, 0.28, 0.56]) {
      add(bg.strake, dx === 0 ? evGlowMat : carbonMat, dx, -0.06, -2.12, parent)
    }
    detachTarget = add(bg.wingMain, carbonMat, 0, 0.54, -2.08, parent)
    aeroRearFlap = add(bg.wingFlap, accentMat, 0, 0.62, -2.14, parent)
    aeroRearFlap.rotation.x = 0.22
    add(bg.brakeLed, brakeLightMat, 0, 0.12, -2.28, parent, { cast: false, receive: false })

    regStripe(add(bg.stripe, evGlowMat, 0, 0.31, 0.12, parent, { cast: false, receive: true }))
    if (decalMat) {
      const hd = add(bg.hoodDecal, decalMat, 0, 0.30, 1.62, parent, { cast: false, receive: true })
      hd.rotation.order = 'YXZ'
      hd.rotation.x = -Math.PI / 2 + 0.14
      const ld = add(bg.doorDecal, decalMat, 0.96, 0.17, 0.02, parent, { cast: false, receive: true })
      ld.rotation.y = Math.PI / 2
      const rd = add(bg.doorDecal, decalMat, -0.96, 0.17, 0.02, parent, { cast: false, receive: true })
      rd.rotation.y = -Math.PI / 2
    }
  }

  return {
    stripes,
    dualTones,
    aeroRearFlap,
    aeroFrontFlap1,
    aeroFrontFlap2,
    detachTarget,
    frontDamageGroup: null,
  }
}
