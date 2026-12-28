// Procedural 3D circuit view using merged ribbon BufferGeometries and InstancedMesh
// for barriers and trackside props to keep draw calls low on mobile browsers.
import {
  Group,
  Mesh,
  PlaneGeometry,
  BoxGeometry,
  CylinderGeometry,
  ConeGeometry,
  BufferGeometry,
  Float32BufferAttribute,
  MeshLambertMaterial,
  MeshBasicMaterial,
  InstancedMesh,
  Object3D,
  Color,
} from 'three'

function buildRibbon(points, innerOffset, outerOffset, y, colorFn = null) {
  const n = points.length
  const positions = []
  const normals = []
  const colors = colorFn ? [] : null
  const indices = []

  const tmpColor = colorFn ? new Color() : null

  for (let i = 0; i <= n; i++) {
    const p = points[i % n]
    const ax = p.x + p.nx * innerOffset
    const az = p.z + p.nz * innerOffset
    const bx = p.x + p.nx * outerOffset
    const bz = p.z + p.nz * outerOffset

    positions.push(ax, y, az, bx, y, bz)
    normals.push(0, 1, 0, 0, 1, 0)

    if (colorFn) {
      colorFn(i % n, tmpColor)
      colors.push(tmpColor.r, tmpColor.g, tmpColor.b, tmpColor.r, tmpColor.g, tmpColor.b)
    }

    if (i < n) {
      const base = i * 2
      indices.push(base, base + 1, base + 2, base + 1, base + 3, base + 2)
    }
  }

  const geo = new BufferGeometry()
  geo.setAttribute('position', new Float32BufferAttribute(positions, 3))
  geo.setAttribute('normal', new Float32BufferAttribute(normals, 3))
  if (colors) {
    geo.setAttribute('color', new Float32BufferAttribute(colors, 3))
  }
  geo.setIndex(indices)
  return geo
}

export function createCircuitView(circuit) {
  const group = new Group()
  const geometries = []
  const materials = []

  const trackGeo = (g) => { geometries.push(g); return g }
  const trackMat = (m) => { materials.push(m); return m }

  const { points, bounds, halfWidth, kerbOffset, barrierOffset, segments, checkpoints, start } = circuit

  // 1. Grass terrain plane
  const grassGeo = trackGeo(new PlaneGeometry(bounds.halfX * 2 + 260, bounds.halfZ * 2 + 260))
  const grassMat = trackMat(new MeshLambertMaterial({ color: 0x3a5f3c }))
  const grass = new Mesh(grassGeo, grassMat)
  grass.rotation.x = -Math.PI / 2
  grass.position.set(bounds.centerX, -0.02, bounds.centerZ)
  group.add(grass)

  // 2. Gravel runoff (left + right combined ribbon)
  const runoffMat = trackMat(new MeshLambertMaterial({ color: 0xb8a98a }))
  for (const side of [-1, 1]) {
    const inner = side * (kerbOffset - 0.1)
    const outer = side * (barrierOffset + 0.5)
    const geo = trackGeo(buildRibbon(points, side > 0 ? inner : outer, side > 0 ? outer : inner, 0.005))
    group.add(new Mesh(geo, runoffMat))
  }

  // 3. Asphalt track surface
  const asphaltGeo = trackGeo(buildRibbon(points, -halfWidth, halfWidth, 0.015))
  const asphaltMat = trackMat(new MeshLambertMaterial({ color: 0x2b3038 }))
  group.add(new Mesh(asphaltGeo, asphaltMat))

  // 4. Alternating red/white kerbs (single material via vertexColors)
  const kerbMat = trackMat(new MeshLambertMaterial({ vertexColors: true }))
  const kerbColorFn = (i, out) => {
    out.setHex(i % 2 === 0 ? 0xe1062c : 0xf1f5f9)
  }
  for (const side of [-1, 1]) {
    const inner = side * halfWidth
    const outer = side * kerbOffset
    const geo = trackGeo(buildRibbon(points, side > 0 ? inner : outer, side > 0 ? outer : inner, 0.025, kerbColorFn))
    group.add(new Mesh(geo, kerbMat))
  }

  // 5. Start/Finish checkered line
  const sfGroup = new Group()
  sfGroup.position.set(start.x, 0.03, start.z)
  sfGroup.rotation.y = start.yaw
  const tileGeo = trackGeo(new PlaneGeometry(1.5, 1.5))
  const whiteMat = trackMat(new MeshBasicMaterial({ color: 0xf8fafc }))
  const blackMat = trackMat(new MeshBasicMaterial({ color: 0x0e1116 }))
  const cols = Math.floor(circuit.width / 1.5)
  const startX = -((cols - 1) * 1.5) * 0.5
  for (let c = 0; c < cols; c++) {
    for (let r = 0; r < 2; r++) {
      const m = new Mesh(tileGeo, (c + r) % 2 === 0 ? whiteMat : blackMat)
      m.rotation.x = -Math.PI / 2
      m.position.set(startX + c * 1.5, 0, (r - 0.5) * 1.5)
      sfGroup.add(m)
    }
  }
  // Overhead start/finish gantry arch
  const gantryMat = trackMat(new MeshLambertMaterial({ color: 0x181d25 }))
  const accentMat = trackMat(new MeshLambertMaterial({ color: 0xe1062c }))
  const pillarGeo = trackGeo(new BoxGeometry(1.0, 8.0, 1.0))
  const leftPillar = new Mesh(pillarGeo, gantryMat)
  leftPillar.position.set(-(halfWidth + 2.5), 4.0, 0)
  const rightPillar = new Mesh(pillarGeo, gantryMat)
  rightPillar.position.set(halfWidth + 2.5, 4.0, 0)
  const beamGeo = trackGeo(new BoxGeometry(circuit.width + 6.0, 1.4, 1.2))
  const beam = new Mesh(beamGeo, gantryMat)
  beam.position.set(0, 7.6, 0)
  const stripGeo = trackGeo(new BoxGeometry(circuit.width + 6.1, 0.35, 1.25))
  const strip = new Mesh(stripGeo, accentMat)
  strip.position.set(0, 8.45, 0)
  sfGroup.add(leftPillar, rightPillar, beam, strip)
  group.add(sfGroup)

  // 6. Ordered checkpoint ground lines (subtle cyan markers)
  const cpGeo = trackGeo(new PlaneGeometry(circuit.width, 0.7))
  const cpMat = trackMat(new MeshBasicMaterial({ color: 0x16c784 }))
  for (let i = 1; i < checkpoints.length; i++) {
    const cp = checkpoints[i]
    const m = new Mesh(cpGeo, cpMat)
    m.rotation.order = 'YXZ'
    m.rotation.y = Math.atan2(cp.tx, cp.tz)
    m.rotation.x = -Math.PI / 2
    m.position.set(cp.x, 0.028, cp.z)
    group.add(m)
  }

  // 7. Instanced track barrier walls (1 draw call for all Box barriers)
  const unitBarrierGeo = trackGeo(new BoxGeometry(1, 1, 1))
  const barrierMat = trackMat(new MeshLambertMaterial({ color: 0xd9e0e6 }))
  const barrierMesh = new InstancedMesh(unitBarrierGeo, barrierMat, segments.length)
  const dummy = new Object3D()
  const cRed = new Color(0xe1062c)
  const cWhite = new Color(0xe2e8f0)
  for (let i = 0; i < segments.length; i++) {
    const s = segments[i]
    dummy.position.set(s.x, s.y, s.z)
    dummy.rotation.set(0, s.yaw, 0)
    dummy.scale.set(s.halfX * 2, s.halfY * 2, s.halfZ * 2)
    dummy.updateMatrix()
    barrierMesh.setMatrixAt(i, dummy.matrix)
    barrierMesh.setColorAt(i, s.index % 4 < 2 ? cRed : cWhite)
  }
  barrierMesh.instanceMatrix.needsUpdate = true
  if (barrierMesh.instanceColor) barrierMesh.instanceColor.needsUpdate = true
  group.add(barrierMesh)

  // 8. Instanced grandstands along main straight
  const standGeo = trackGeo(new BoxGeometry(16, 6, 12))
  const standMat = trackMat(new MeshLambertMaterial({ color: 0x2a313c }))
  const standCount = 4
  const stands = new InstancedMesh(standGeo, standMat, standCount)
  for (let i = 0; i < standCount; i++) {
    dummy.position.set(-(barrierOffset + 14), 3, -60 + i * 32)
    dummy.rotation.set(0, 0, 0)
    dummy.scale.set(1, 1, 1)
    dummy.updateMatrix()
    stands.setMatrixAt(i, dummy.matrix)
  }
  stands.instanceMatrix.needsUpdate = true
  group.add(stands)

  // 9. Instanced light poles around the circuit
  const poleGeo = trackGeo(new CylinderGeometry(0.18, 0.25, 9, 6))
  const poleMat = trackMat(new MeshLambertMaterial({ color: 0x525d6b }))
  const poleIndices = []
  for (let i = 0; i < points.length; i += 10) poleIndices.push(i)
  const poles = new InstancedMesh(poleGeo, poleMat, poleIndices.length)
  for (let i = 0; i < poleIndices.length; i++) {
    const p = points[poleIndices[i]]
    const side = i % 2 === 0 ? 1 : -1
    dummy.position.set(p.x + p.nx * (barrierOffset + 3) * side, 4.5, p.z + p.nz * (barrierOffset + 3) * side)
    dummy.rotation.set(0, 0, 0)
    dummy.scale.set(1, 1, 1)
    dummy.updateMatrix()
    poles.setMatrixAt(i, dummy.matrix)
  }
  poles.instanceMatrix.needsUpdate = true
  group.add(poles)

  // 10. Instanced stylized low-poly trees around outer perimeter
  const trunkGeo = trackGeo(new CylinderGeometry(0.4, 0.6, 4, 5))
  const trunkMat = trackMat(new MeshLambertMaterial({ color: 0x5c4033 }))
  const crownGeo = trackGeo(new ConeGeometry(3.2, 7.5, 6))
  const crownMat = trackMat(new MeshLambertMaterial({ color: 0x2d5a27 }))
  const treeCoords = []
  for (let i = 0; i < points.length; i += 4) {
    const p = points[i]
    const side = i % 8 === 0 ? -1 : 1
    const dist = barrierOffset + 22 + ((i * 7) % 18)
    treeCoords.push([p.x + p.nx * dist * side, p.z + p.nz * dist * side])
  }
  const trunks = new InstancedMesh(trunkGeo, trunkMat, treeCoords.length)
  const crowns = new InstancedMesh(crownGeo, crownMat, treeCoords.length)
  for (let i = 0; i < treeCoords.length; i++) {
    const [tx, tz] = treeCoords[i]
    const scale = 0.8 + ((i * 13) % 5) * 0.12
    dummy.position.set(tx, 2 * scale, tz)
    dummy.rotation.set(0, 0, 0)
    dummy.scale.set(scale, scale, scale)
    dummy.updateMatrix()
    trunks.setMatrixAt(i, dummy.matrix)

    dummy.position.set(tx, 6.5 * scale, tz)
    dummy.updateMatrix()
    crowns.setMatrixAt(i, dummy.matrix)
  }
  trunks.instanceMatrix.needsUpdate = true
  crowns.instanceMatrix.needsUpdate = true
  group.add(trunks, crowns)

  return {
    group,
    dispose() {
      for (let i = 0; i < geometries.length; i++) geometries[i].dispose()
      for (let i = 0; i < materials.length; i++) materials[i].dispose()
      geometries.length = 0
      materials.length = 0
    },
  }
}
