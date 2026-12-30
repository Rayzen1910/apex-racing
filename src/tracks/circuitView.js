// Procedural 3D circuit view using merged ribbon BufferGeometries and InstancedMesh
// for barriers and trackside props to keep draw calls low on mobile browsers.
import {
  Group,
  Mesh,
  PlaneGeometry,
  BoxGeometry,
  CylinderGeometry,
  ConeGeometry,
  IcosahedronGeometry,
  BufferGeometry,
  Float32BufferAttribute,
  MeshLambertMaterial,
  MeshStandardMaterial,
  MeshBasicMaterial,
  ShaderMaterial,
  InstancedMesh,
  Object3D,
  Color,
  Vector3,
} from 'three'
import { getQualityPreset } from '../effects/qualityTiers.js'
import { createTrackAtmosphere } from './trackAtmosphere.js'

function buildRibbon(points, innerOffset, outerOffset, innerY, outerY, colorFn = null, uvScaleV = 0.08) {
  const n = points.length
  const positions = []
  const uvs = []
  const colors = colorFn ? [] : null
  const indices = []

  const tmpColor = colorFn ? new Color() : null
  let dist = 0

  // Segment end points (inner/outer) so normals can be derived from the actual
  // sloped geometry instead of assuming flat (0,1,0) everywhere.
  const inners = []
  const outers = []
  for (let i = 0; i <= n; i++) {
    const p = points[i % n]
    if (i > 0) {
      const prev = points[(i - 1) % n]
      dist += Math.hypot(p.x - prev.x, p.z - prev.z)
    }
    const ax = p.x + p.nx * innerOffset
    const az = p.z + p.nz * innerOffset
    const bx = p.x + p.nx * outerOffset
    const bz = p.z + p.nz * outerOffset

    // Interpolate height across the strip so kerbs/runoff ramp seamlessly.
    const ay = innerY
    const by = outerY

    positions.push(ax, ay, az, bx, by, bz)
    uvs.push(0, dist * uvScaleV, 1, dist * uvScaleV)
    inners.push({ x: ax, y: ay, z: az })
    outers.push({ x: bx, y: by, z: bz })

    if (colorFn) {
      colorFn(i % n, tmpColor)
      colors.push(tmpColor.r, tmpColor.g, tmpColor.b, tmpColor.r, tmpColor.g, tmpColor.b)
    }

    if (i < n) {
      const base = i * 2
      indices.push(base, base + 1, base + 2, base + 1, base + 3, base + 2)
    }
  }

  const normals = new Float32Array(positions.length)
  for (let i = 0; i <= n; i++) {
    const in1 = inners[i]
    const out1 = outers[i]
    // Along-track direction from this segment's inner point to the next.
    const in2 = inners[(i + 1) % (n + 1)]
    const out2 = outers[(i + 1) % (n + 1)]
    const along = new Vector3(in2.x - in1.x, in2.y - in1.y, in2.z - in1.z)
    const across = new Vector3(out1.x - in1.x, out1.y - in1.y, out1.z - in1.z)
    let nrm = new Vector3().crossVectors(along, across)
    if (nrm.lengthSq() < 0.0001) nrm.set(0, 1, 0)
    else {
      nrm.normalize()
      if (nrm.y < 0) nrm.negate()
    }
    const base = i * 6
    normals[base] = nrm.x
    normals[base + 1] = nrm.y
    normals[base + 2] = nrm.z
    normals[base + 3] = nrm.x
    normals[base + 4] = nrm.y
    normals[base + 5] = nrm.z
  }

  const geo = new BufferGeometry()
  geo.setAttribute('position', new Float32BufferAttribute(positions, 3))
  geo.setAttribute('normal', new Float32BufferAttribute(normals, 3))
  geo.setAttribute('uv', new Float32BufferAttribute(uvs, 2))
  if (colors) {
    geo.setAttribute('color', new Float32BufferAttribute(colors, 3))
  }
  geo.setIndex(indices)
  return geo
}

function applySurfaceMaps(material, maps, fallbackColor, { roughness = 0.85, useColorMap = true } = {}) {
  const nextMap = maps && useColorMap ? maps.map : null
  const nextBump = maps ? maps.bumpMap : null
  const nextNormal = maps ? (maps.normalMap ?? null) : null
  const nextRoughMap = maps ? maps.roughnessMap : null
  const nextBumpScale = maps ? maps.bumpScale : 0
  const nextRough = maps ? 1.0 : roughness
  const nextColor = maps && useColorMap ? 0xffffff : fallbackColor

  const needsRecompile = (
    Boolean(material.map) !== Boolean(nextMap) ||
    Boolean(material.bumpMap) !== Boolean(nextBump) ||
    Boolean(material.normalMap) !== Boolean(nextNormal) ||
    Boolean(material.roughnessMap) !== Boolean(nextRoughMap)
  )

  material.color.setHex(nextColor)
  material.map = nextMap
  material.bumpMap = nextBump
  material.bumpScale = nextBumpScale
  material.normalMap = nextNormal
  material.roughnessMap = nextRoughMap
  material.roughness = nextRough
  if (needsRecompile) material.needsUpdate = true
}

export function createCircuitView(circuit, options = {}) {
  const group = new Group()
  const geometries = []
  const materials = []

  const trackGeo = (g) => { geometries.push(g); return g }
  const trackMat = (m) => { materials.push(m); return m }

  const { points, bounds, halfWidth, kerbOffset, barrierOffset, segments, checkpoints, start } = circuit
  const initialPreset = getQualityPreset(options.qualityTier ?? 'medium')
  const initialTextures = options.textureSet ?? null

  // 1. Grass terrain plane with rolling contour.
  // Visual-only elevation: physics still collides against the flat ground Box slab in circuitPhysics.js.
  // ponytail: ceiling = no terrain LOD and no terrain/car collision; low tier stays flat (amp 0).
  const terrainSegX = 40
  const terrainSegZ = 40
  const terrainW = bounds.halfX * 2 + 320
  const terrainD = bounds.halfZ * 2 + 320
  const cx = bounds.centerX
  const cz = bounds.centerZ
  const maxR = Math.hypot(bounds.halfX + 160, bounds.halfZ + 160) // center to geometry corner
  const grassGeo = trackGeo(new PlaneGeometry(terrainW, terrainD, terrainSegX, terrainSegZ))
  const grassMat = trackMat(new MeshStandardMaterial({ color: 0x5e6a32, metalness: 0.0, roughness: 0.92 }))
  const grass = new Mesh(grassGeo, grassMat)
  grass.rotation.x = -Math.PI / 2
  grass.position.set(cx, -0.02, cz)
  grass.receiveShadow = true
  group.add(grass)

  const posAttr = grassGeo.attributes.position
  const vertexCount = posAttr.count
  const baseWX = new Float32Array(vertexCount)
  const baseWZ = new Float32Array(vertexCount)
  for (let i = 0; i < vertexCount; i++) {
    const lx = posAttr.getX(i)
    const ly = posAttr.getY(i)
    baseWX[i] = cx + lx
    baseWZ[i] = cz - ly // PlaneGeometry is XY; mesh rotated -PI/2 about X, so local -Y maps to world Z
  }
  const setTerrainHeight = (amp) => {
    for (let i = 0; i < vertexCount; i++) {
      const d = Math.min(Math.hypot(baseWX[i] - cx, baseWZ[i] - cz) / maxR, 1)
      const t = d < 0.55 ? 0 : (d - 0.55) / 0.45
      const h = amp * (t * t)
      posAttr.setZ(i, h) // world Y = -0.02 + h; corridor flat at -0.02, rising smoothly to rolling olive hills outward
    }
    posAttr.needsUpdate = true
    grassGeo.computeVertexNormals()
  }

  // 2. Gravel runoff (left + right combined ribbon)
  const runoffMat = trackMat(new MeshStandardMaterial({ color: 0xb8a98a, metalness: 0.0, roughness: 0.95 }))
  const gravelOuterMat = trackMat(new MeshStandardMaterial({ color: 0x2d442d, metalness: 0.0, roughness: 0.96 }))
  for (const side of [-1, 1]) {
    const inner = side * (kerbOffset - 0.1)
    const outer = side * (barrierOffset + 0.5)
    const geo = trackGeo(buildRibbon(points, side > 0 ? inner : outer, side > 0 ? outer : inner, 0.005, 0.005, null, 0.14))
    const runoff = new Mesh(geo, runoffMat)
    runoff.receiveShadow = true
    group.add(runoff)

    // Outer gravel / service verge depth strip behind the barrier line
    const vergeIn = side * (barrierOffset + 0.4)
    const vergeOut = side * (barrierOffset + 3.4)
    const vergeGeo = trackGeo(buildRibbon(points, side > 0 ? vergeIn : vergeOut, side > 0 ? vergeOut : vergeIn, -0.004, -0.004, null, 0.12))
    const verge = new Mesh(vergeGeo, gravelOuterMat)
    verge.receiveShadow = true
    group.add(verge)
  }

  // 3. Asphalt track surface with optional Ultra-only 3-step parallax height offset feel.
  const parallaxUniforms = {
    uParallaxScale: { value: initialPreset.parallaxMapping ? 0.012 : 0.0 },
  }
  const asphaltGeo = trackGeo(buildRibbon(points, -halfWidth, halfWidth, 0.015, 0.015, null, 0.09))
  const asphaltMat = trackMat(new MeshStandardMaterial({ color: 0x2b3038, metalness: 0.04, roughness: 0.84 }))
  asphaltMat.onBeforeCompile = (shader) => {
    shader.uniforms.uParallaxScale = parallaxUniforms.uParallaxScale
    shader.fragmentShader = 'uniform float uParallaxScale;\n' + shader.fragmentShader
    shader.fragmentShader = shader.fragmentShader.replace(
      '#include <map_fragment>',
      `#ifdef USE_MAP
        vec2 pUv = vMapUv;
        #ifdef USE_BUMPMAP
          if (uParallaxScale > 0.0001) {
            vec2 viewOff = normalize(vViewPosition).xy * uParallaxScale;
            float h0 = texture2D(bumpMap, pUv).r;
            pUv -= viewOff * (1.0 - h0) * 0.45;
            float h1 = texture2D(bumpMap, pUv).r;
            pUv -= viewOff * (1.0 - h1) * 0.35;
          }
        #endif
        vec4 sampledDiffuseColor = texture2D(map, pUv);
        diffuseColor *= sampledDiffuseColor;
      #endif`
    )
  }
  const asphalt = new Mesh(asphaltGeo, asphaltMat)
  asphalt.receiveShadow = true
  group.add(asphalt)

  // Crisp white edge lines at both track borders (inside the kerbs).
  const edgeLineMat = trackMat(new MeshBasicMaterial({ color: 0xffffff }))
  for (const side of [-1, 1]) {
    const inner = side * (halfWidth - 0.06)
    const outer = side * (halfWidth - 0.32)
    const geo = trackGeo(buildRibbon(points, inner, outer, 0.04, 0.04, null, 0.04))
    const line = new Mesh(geo, edgeLineMat)
    line.receiveShadow = true
    group.add(line)
  }

  // Longitudinal rubbered racing line down the track center (subtle dark tint, not a flat black stripe).
  const raceLineMat = trackMat(new MeshBasicMaterial({ color: 0x0c0e12, transparent: true, opacity: 0.22, depthWrite: false }))
  const raceLineGeo = trackGeo(buildRibbon(points, -1.6, 1.6, 0.028, 0.028, null, 0.05))
  const raceLine = new Mesh(raceLineGeo, raceLineMat)
  raceLine.renderOrder = 1
  group.add(raceLine)

  // 4. Alternating red/white kerbs (single material via vertexColors)
  const kerbMat = trackMat(new MeshStandardMaterial({ vertexColors: true, metalness: 0.02, roughness: 0.68 }))
  const kerbColorFn = (i, out) => {
    out.setHex(i % 2 === 0 ? 0xe1062c : 0xf1f5f9)
  }
  for (const side of [-1, 1]) {
    const inner = side * halfWidth
    const outer = side * kerbOffset
    // Ramp kerb up from asphalt level at the track edge to kerb top at the outer edge.
    // Order flips for side === -1 (inner/outer offsets are swapped), so mirror the heights.
    const kInnerY = side > 0 ? 0.015 : 0.025
    const kOuterY = side > 0 ? 0.025 : 0.015
    const geo = trackGeo(buildRibbon(points, side > 0 ? inner : outer, side > 0 ? outer : inner, kInnerY, kOuterY, kerbColorFn, 0.16))
    const kerb = new Mesh(geo, kerbMat)
    kerb.receiveShadow = true
    group.add(kerb)
  }

  const windUniforms = {
    uWindTime: { value: 0 },
    uWindStrength: { value: initialPreset.windSway ? 0.28 : 0.0 },
  }
  const leafUniforms = {
    uTranslucency: { value: initialPreset.leafTranslucency ? (initialPreset.id === 'ultra' ? 0.48 : 0.34) : 0.0 },
    uSunDir: { value: new Vector3(28, 24, -32).normalize() },
  }
  const waterUniforms = {
    uRippleTime: { value: 0 },
    uSunDir: leafUniforms.uSunDir,
  }

  // Decorative trackside water ponds (Ultra only, well outside barriers — zero physics effect).
  const waterGroup = new Group()
  const waterGeo = trackGeo(new PlaneGeometry(28, 18, 1, 1))
  const waterMat = trackMat(new ShaderMaterial({
    transparent: true,
    depthWrite: false,
    uniforms: waterUniforms,
    vertexShader: /* glsl */ `
      varying vec2 vUv;
      varying vec3 vWorldPos;
      void main() {
        vUv = uv;
        vec4 wp = modelMatrix * vec4(position, 1.0);
        vWorldPos = wp.xyz;
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uRippleTime;
      uniform vec3 uSunDir;
      varying vec2 vUv;
      varying vec3 vWorldPos;
      void main() {
        vec2 c = vUv - 0.5;
        float dist = length(c * vec2(1.0, 0.85));
        float edge = 1.0 - smoothstep(0.32, 0.49, dist);
        if (edge <= 0.01) discard;
        float r1 = sin(dist * 38.0 - uRippleTime * 2.8);
        float r2 = sin((c.x * 16.0 + c.y * 10.0) + uRippleTime * 1.9);
        vec3 n = normalize(vec3(r1 * 0.06 + r2 * 0.04, 1.0, r1 * 0.05 - r2 * 0.04));
        vec3 v = normalize(cameraPosition - vWorldPos);
        float fresnel = pow(1.0 - max(0.0, dot(n, v)), 3.0);
        vec3 h = normalize(uSunDir + v);
        float spec = pow(max(0.0, dot(n, h)), 48.0);
        vec3 deep = vec3(0.07, 0.16, 0.24);
        vec3 sky = vec3(0.86, 0.76, 0.56);
        vec3 col = mix(deep, sky, clamp(fresnel * 0.85 + 0.18, 0.0, 1.0)) + vec3(1.0, 0.96, 0.88) * spec * 0.85;
        gl_FragColor = vec4(col, edge * 0.82);
      }
    `,
  }))
  const pondIndices = [Math.floor(points.length * 0.28), Math.floor(points.length * 0.72)]
  for (let i = 0; i < pondIndices.length; i++) {
    const p = points[pondIndices[i] % points.length]
    const side = i % 2 === 0 ? 1 : -1
    const pond = new Mesh(waterGeo, waterMat)
    pond.rotation.x = -Math.PI / 2
    pond.position.set(p.x + p.nx * (barrierOffset + 24) * side, 0.04, p.z + p.nz * (barrierOffset + 24) * side)
    waterGroup.add(pond)
  }
  waterGroup.visible = Boolean(initialPreset.waterRipples)
  group.add(waterGroup)

  const applyQuality = (tier, textureSet = initialTextures) => {
    const preset = getQualityPreset(tier)
    const useMaps = Boolean(preset.proceduralTextures && textureSet && textureSet.active)
    const useWeathering = Boolean(useMaps && preset.trackWeathering)
    setTerrainHeight(preset.id === 'low' ? 0 : preset.id === 'medium' ? 2 : preset.id === 'high' ? 4 : 6)
    applySurfaceMaps(grassMat, useMaps ? textureSet.get('grass') : null, 0x5e6a32, { roughness: 0.92 })
    applySurfaceMaps(runoffMat, useMaps ? textureSet.get('gravel') : null, 0xb8a98a, { roughness: 0.95 })
    // Dark-green astroturf verge beyond the barrier line.
    applySurfaceMaps(gravelOuterMat, useMaps ? textureSet.get('grass') : null, 0x2d442d, { roughness: 0.96 })
    applySurfaceMaps(asphaltMat, useWeathering ? textureSet.get('asphalt') : null, 0x2b3038, { roughness: 0.84 })
    applySurfaceMaps(kerbMat, useWeathering ? textureSet.get('kerb') : null, 0xffffff, { roughness: 0.68, useColorMap: false })
    applySurfaceMaps(barrierMat, useMaps ? textureSet.get('concrete') : null, 0xd9e0e6, { roughness: 0.88 })
    windUniforms.uWindStrength.value = preset.windSway ? 0.28 : 0.0
    parallaxUniforms.uParallaxScale.value = preset.parallaxMapping ? 0.012 : 0.0
    leafUniforms.uTranslucency.value = preset.leafTranslucency ? (preset.id === 'ultra' ? 0.48 : 0.34) : 0.0
    waterGroup.visible = Boolean(preset.waterRipples)
    applyFoliageQuality(preset.id)
    atmosphere.applyQuality(preset.id)
  }

  // Defer initial applyQuality until foliage instanced meshes exist
  const atmosphere = createTrackAtmosphere(circuit, { qualityTier: initialPreset.id })
  group.add(atmosphere.group)

  // 5. Start/Finish checkered line (batched into 2 InstancedMeshes -> 2 draw calls instead of ~24)
  const sfGroup = new Group()
  sfGroup.position.set(start.x, 0.03, start.z)
  sfGroup.rotation.y = start.yaw
  const tileGeo = trackGeo(new PlaneGeometry(1.5, 1.5))
  const whiteMat = trackMat(new MeshStandardMaterial({ color: 0xf8fafc, metalness: 0.0, roughness: 0.78 }))
  const blackMat = trackMat(new MeshStandardMaterial({ color: 0x0e1116, metalness: 0.0, roughness: 0.82 }))
  const cols = Math.floor(circuit.width / 1.5)
  const startX = -((cols - 1) * 1.5) * 0.5
  const sfWhite = []
  const sfBlack = []
  for (let c = 0; c < cols; c++) {
    for (let r = 0; r < 2; r++) {
      const pos = [startX + c * 1.5, (r - 0.5) * 1.5]
      if ((c + r) % 2 === 0) sfWhite.push(pos)
      else sfBlack.push(pos)
    }
  }
  const sfDummy = new Object3D()
  for (const [arr, mat] of [[sfWhite, whiteMat], [sfBlack, blackMat]]) {
    const im = new InstancedMesh(tileGeo, mat, Math.max(1, arr.length))
    for (let i = 0; i < arr.length; i++) {
      sfDummy.position.set(arr[i][0], 0, arr[i][1])
      sfDummy.rotation.set(-Math.PI / 2, 0, 0)
      sfDummy.scale.set(1, 1, 1)
      sfDummy.updateMatrix()
      im.setMatrixAt(i, sfDummy.matrix)
    }
    im.count = arr.length
    im.receiveShadow = true
    im.instanceMatrix.needsUpdate = true
    sfGroup.add(im)
  }
  group.add(sfGroup)

  // 7. Instanced track barrier walls (1 draw call for all Box barriers)
  const unitBarrierGeo = trackGeo(new BoxGeometry(1, 1, 1))
  const barrierMat = trackMat(new MeshStandardMaterial({ color: 0xd9e0e6, metalness: 0.02, roughness: 0.88 }))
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
  barrierMesh.castShadow = true
  barrierMesh.receiveShadow = true
  barrierMesh.instanceMatrix.needsUpdate = true
  if (barrierMesh.instanceColor) barrierMesh.instanceColor.needsUpdate = true
  group.add(barrierMesh)

  // 8. Dense tier-aware instanced foliage (layered evergreens, broadleaf canopies, low bushes)
  const applyWindAndLeafShader = (mat, heightRange = 8.0) => {
    mat.onBeforeCompile = (shader) => {
      shader.uniforms.uWindTime = windUniforms.uWindTime
      shader.uniforms.uWindStrength = windUniforms.uWindStrength
      shader.uniforms.uTranslucency = leafUniforms.uTranslucency
      shader.uniforms.uSunDir = leafUniforms.uSunDir
      shader.vertexShader = 'uniform float uWindTime;\nuniform float uWindStrength;\nvarying vec3 vCrownViewDir;\n' + shader.vertexShader
      shader.vertexShader = shader.vertexShader.replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
        if (uWindStrength > 0.001) {
          float h = clamp((position.y + ${(heightRange * 0.5).toFixed(2)}) / ${heightRange.toFixed(2)}, 0.0, 1.0);
          float phase = uWindTime * 1.65;
          #ifdef USE_INSTANCING
            phase += instanceMatrix[3].x * 0.07 + instanceMatrix[3].z * 0.05;
          #endif
          transformed.x += sin(phase) * uWindStrength * h * h;
          transformed.z += cos(phase * 0.83) * uWindStrength * 0.6 * h * h;
        }`
      )
      shader.vertexShader = shader.vertexShader.replace(
        '#include <worldpos_vertex>',
        `#include <worldpos_vertex>
        vec4 cwPos = modelMatrix * vec4(transformed, 1.0);
        #ifdef USE_INSTANCING
          cwPos = modelMatrix * instanceMatrix * vec4(transformed, 1.0);
        #endif
        vCrownViewDir = normalize(cameraPosition - cwPos.xyz);`
      )
      shader.fragmentShader = 'uniform float uTranslucency;\nuniform vec3 uSunDir;\nvarying vec3 vCrownViewDir;\n' + shader.fragmentShader
      shader.fragmentShader = shader.fragmentShader.replace(
        '#include <dithering_fragment>',
        `if (uTranslucency > 0.001) {
          float back = pow(max(0.0, dot(-uSunDir, normalize(vCrownViewDir))), 2.2);
          gl_FragColor.rgb += vec3(0.28, 0.42, 0.08) * back * uTranslucency;
        }
        #include <dithering_fragment>`
      )
    }
    mat.customProgramCacheKey = () => `apex-foliage-v2-${heightRange}`
  }

  const trunkGeo = trackGeo(new CylinderGeometry(0.35, 0.55, 3.8, 5))
  const trunkMat = trackMat(new MeshLambertMaterial({ color: 0x5c4033 }))
  const pineLowerGeo = trackGeo(new ConeGeometry(3.1, 4.8, 5))
  const pineUpperGeo = trackGeo(new ConeGeometry(2.2, 4.2, 5))
  const broadleafGeo = trackGeo(new IcosahedronGeometry(2.7, 0))
  const bushGeo = trackGeo(new IcosahedronGeometry(1.35, 0))

  const pineMat = trackMat(new MeshLambertMaterial({ color: 0xffffff }))
  const broadleafMat = trackMat(new MeshLambertMaterial({ color: 0xffffff }))
  const bushMat = trackMat(new MeshLambertMaterial({ color: 0xffffff }))
  applyWindAndLeafShader(pineMat, 7.5)
  applyWindAndLeafShader(broadleafMat, 5.4)
  applyWindAndLeafShader(bushMat, 2.7)

  const foliageHash = (seed) => {
    const x = Math.sin(seed * 12.9898 + 78.233) * 43758.5453
    return x - Math.floor(x)
  }
  const minDistToTrack = (x, z) => {
    let bestSq = Infinity
    for (let i = 0; i < points.length; i++) {
      const dx = x - points[i].x
      const dz = z - points[i].z
      const dSq = dx * dx + dz * dz
      if (dSq < bestSq) bestSq = dSq
    }
    return Math.sqrt(bestSq)
  }

  const evergreenSpots = []
  const broadleafSpots = []
  const bushSpots = []

  // Trackside & foothill clusters
  for (let i = 0; i < points.length; i += 2) {
    const p = points[i]
    for (const side of [-1, 1]) {
      const h0 = foliageHash(i * 17.3 + side * 9.1)
      const h1 = foliageHash(i * 31.7 + side * 4.3)
      const dist = barrierOffset + 22 + h0 * 52
      const tx = p.x + p.nx * dist * side
      const tz = p.z + p.nz * dist * side
      if (minDistToTrack(tx, tz) < barrierOffset + 18) continue
      const scale = 0.78 + h1 * 0.58
      if (h0 < 0.54) {
        evergreenSpots.push({ x: tx, z: tz, scale, tint: h1 > 0.5 ? 0x265327 : 0x2f6430 })
      } else {
        broadleafSpots.push({ x: tx, z: tz, scale, tint: h1 > 0.5 ? 0x3b7231 : 0x4b7f36 })
      }
      if (h1 > 0.25) {
        const bDist = barrierOffset + 14 + h1 * 18
        const bx = p.x + p.nx * bDist * side
        const bz = p.z + p.nz * bDist * side
        if (minDistToTrack(bx, bz) >= barrierOffset + 10) {
          bushSpots.push({ x: bx, z: bz, scale: 0.75 + h0 * 0.65, tint: h0 > 0.5 ? 0x35622b : 0x4a7838 })
        }
      }
    }
  }

  // Infield islands & outer hill groves — clustered in natural stands, not a uniform ring.
  const groveCount = 54
  const safeR = Math.max(bounds.halfX, bounds.halfZ) + 42
  for (let g = 0; g < groveCount; g++) {
    const g0 = foliageHash(g * 43.1 + 1.7)
    const g1 = foliageHash(g * 67.9 + 3.2)
    const gAng = (g / groveCount) * Math.PI * 2 + (g0 - 0.5) * 0.12
    const gR = safeR + 18 + g1 * 230
    const gx = bounds.centerX + Math.cos(gAng) * gR
    const gz = bounds.centerZ + Math.sin(gAng) * gR
    const groveSize = 5 + Math.floor(g0 * 6)
    for (let i = 0; i < groveSize; i++) {
      const h0 = foliageHash(g * 91.7 + i * 13.3)
      const h1 = foliageHash(g * 53.9 + i * 29.1)
      const tx = gx + Math.cos(h0 * Math.PI * 2) * (4 + h1 * 24)
      const tz = gz + Math.sin(h0 * Math.PI * 2) * (4 + h1 * 24)
      if (minDistToTrack(tx, tz) < barrierOffset + 22) continue
      const scale = 0.85 + h1 * 0.85
      const tint = h1 > 0.66 ? 0x3e6f33 : h1 > 0.33 ? 0x2d5b2b : 0x244e25
      if ((g + i) % 3 !== 0) {
        evergreenSpots.push({ x: tx, z: tz, scale, tint })
      } else {
        broadleafSpots.push({ x: tx, z: tz, scale, tint: h1 > 0.5 ? 0x4b7f36 : 0x578a3c })
      }
    }
  }

  const totalTrees = evergreenSpots.length + broadleafSpots.length
  const trunks = new InstancedMesh(trunkGeo, trunkMat, Math.max(1, totalTrees))
  const pineLowers = new InstancedMesh(pineLowerGeo, pineMat, Math.max(1, evergreenSpots.length))
  const pineUppers = new InstancedMesh(pineUpperGeo, pineMat, Math.max(1, evergreenSpots.length))
  const broadleafCrowns = new InstancedMesh(broadleafGeo, broadleafMat, Math.max(1, broadleafSpots.length))
  const bushes = new InstancedMesh(bushGeo, bushMat, Math.max(1, bushSpots.length))
  const foliageColor = new Color()

  let trunkIdx = 0
  for (let i = 0; i < evergreenSpots.length; i++) {
    const e = evergreenSpots[i]
    dummy.position.set(e.x, 1.8 * e.scale, e.z)
    dummy.rotation.set(0, (i * 1.1) % (Math.PI * 2), 0)
    dummy.scale.set(e.scale, e.scale, e.scale)
    dummy.updateMatrix()
    trunks.setMatrixAt(trunkIdx++, dummy.matrix)

    dummy.position.set(e.x, 4.6 * e.scale, e.z)
    dummy.updateMatrix()
    pineLowers.setMatrixAt(i, dummy.matrix)

    dummy.position.set(e.x, 7.1 * e.scale, e.z)
    dummy.updateMatrix()
    pineUppers.setMatrixAt(i, dummy.matrix)

    foliageColor.setHex(e.tint)
    pineLowers.setColorAt(i, foliageColor)
    pineUppers.setColorAt(i, foliageColor)
  }
  for (let i = 0; i < broadleafSpots.length; i++) {
    const b = broadleafSpots[i]
    dummy.position.set(b.x, 1.8 * b.scale, b.z)
    dummy.rotation.set(0, (i * 0.9) % (Math.PI * 2), 0)
    dummy.scale.set(b.scale, b.scale, b.scale)
    dummy.updateMatrix()
    trunks.setMatrixAt(trunkIdx++, dummy.matrix)

    dummy.position.set(b.x, 4.8 * b.scale, b.z)
    dummy.scale.set(b.scale * 1.08, b.scale * 0.85, b.scale * 1.08)
    dummy.updateMatrix()
    broadleafCrowns.setMatrixAt(i, dummy.matrix)
    foliageColor.setHex(b.tint)
    broadleafCrowns.setColorAt(i, foliageColor)
  }
  for (let i = 0; i < bushSpots.length; i++) {
    const b = bushSpots[i]
    dummy.position.set(b.x, 0.7 * b.scale, b.z)
    dummy.rotation.set(0, (i * 1.7) % (Math.PI * 2), 0)
    dummy.scale.set(b.scale * 1.25, b.scale * 0.72, b.scale * 1.25)
    dummy.updateMatrix()
    bushes.setMatrixAt(i, dummy.matrix)
    foliageColor.setHex(b.tint)
    bushes.setColorAt(i, foliageColor)
  }
  for (const im of [trunks, pineLowers, pineUppers, broadleafCrowns, bushes]) {
    im.castShadow = true
    im.receiveShadow = true
    im.instanceMatrix.needsUpdate = true
    if (im.instanceColor) im.instanceColor.needsUpdate = true
  }
  group.add(trunks, pineLowers, pineUppers, broadleafCrowns, bushes)

  function applyFoliageQuality(tier) {
    const scaleByTier = tier === 'low' ? 0.22 : (tier === 'medium' ? 0.58 : (tier === 'high' ? 0.88 : 1.0))
    const eCount = Math.round(evergreenSpots.length * scaleByTier)
    const bCount = Math.round(broadleafSpots.length * scaleByTier)
    const sCount = Math.round(bushSpots.length * scaleByTier)
    pineLowers.count = eCount
    pineUppers.count = eCount
    broadleafCrowns.count = bCount
    bushes.count = sCount
    trunks.count = eCount + bCount
  }
  applyQuality(initialPreset.id, initialTextures)

  return {
    group,
    applyQuality,
    updateWind(timeSec) {
      if (windUniforms.uWindStrength.value > 0.001) {
        windUniforms.uWindTime.value = timeSec
      }
      if (waterGroup.visible) {
        waterUniforms.uRippleTime.value = timeSec
      }
    },
    updateCrowd: (dt) => atmosphere.updateCrowd(dt),
    updateStartLights: (raceState) => atmosphere.updateStartLights(raceState),
    dispose() {
      atmosphere.dispose()
      for (let i = 0; i < geometries.length; i++) geometries[i].dispose()
      for (let i = 0; i < materials.length; i++) materials[i].dispose()
      geometries.length = 0
      materials.length = 0
    },
  }
}
