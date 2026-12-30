import { Vec3 } from 'cannon-es'
import { Scene, Color, Fog, PerspectiveCamera, HemisphereLight, DirectionalLight, CubeCamera, WebGLCubeRenderTarget, PMREMGenerator, LinearMipmapLinearFilter, Vector3 } from 'three'
import { startLoop } from './core/Loop.js'
import { createRuntimeStatus, RUNTIME_STATES } from './core/runtimeStatus.js'
import { createRenderer } from './rendering/createRenderer.js'
import { createChaseCamera, BASE_FOV } from './rendering/ChaseCamera.js'
import { createBroadcastIntro, INTRO_MODES } from './camera/broadcastIntro.js'
import { createProceduralTextureSet } from './rendering/proceduralTextures.js'
import { createSkyDome, createProceduralEnvMap, createSunGlareSprite } from './rendering/skyEnvironment.js'
import { createWorld, FIXED_STEP } from './physics/createWorld.js'
import { createStepper } from './physics/createStepper.js'
import { createComposer } from './effects/createComposer.js'
import { getQualityPreset, QUALITY_PRESETS } from './effects/qualityTiers.js'
import { createTrackParticles } from './effects/trackParticles.js'
import { createSkidmarks } from './effects/skidmarks.js'
import {
  CRASH_STAGES,
  AI_DAMAGE_CONFIG,
  createCrashFx,
  createDamageState,
  resetDamageState,
  applyCollisionDamage,
  stepDamageState,
} from './effects/crashFx.js'
import { createEngineAudio } from './audio/engineAudio.js'
import { createInput, createKeyboardSource, createTouchSource } from './controls/createInput.js'
import { createGamepadSource } from './controls/createGamepad.js'
import { loadControlSettings, saveControlSettings, resetControlSettings } from './controls/settings.js'
import { createFormulaCar } from './vehicles/FormulaCar.js'
import { CAR } from './vehicles/config.js'
import {
  loadGarageLoadout,
  saveGarageLoadout,
  applyGarageConfig,
  resolveErsRegenMultiplier,
  getCarSpec,
} from './vehicles/carCatalog.js'
import { createCarView } from './vehicles/FormulaCarView.js'
import { createSafetyCarView } from './vehicles/SafetyCarView.js'
import { createCircuitData } from './tracks/circuitData.js'
import { createCircuitPhysics } from './tracks/circuitPhysics.js'
import { createCircuitView } from './tracks/circuitView.js'
import { createLapTracker } from './race/lapTracker.js'
import { createRaceSession, createOffTrackChecker, RACE_PHASES } from './race/raceSession.js'
import {
  MODE_IDS,
  DEFAULT_MODE_ID,
  DEFAULT_LAP_COUNT,
  DEFAULT_AI_COUNT,
  getGameMode,
  validateLapCount,
  validateAiCount,
  getDifficultyDefinition,
  loadDifficulty,
  saveDifficulty,
  loadRecords,
  recordLapTime,
  recordSessionResult,
} from './race/gameModes.js'
import { createTelemetry } from './race/telemetry.js'
import { createAeroState, resetAeroState, evaluateAeroEffects, applyAeroForce } from './race/aeroEffects.js'
import { createErsState, resetErsState, stepErsState, applyErsBoost } from './race/ersSystem.js'
import { createRaceFlagState, resetRaceFlagState, stepRaceFlags } from './race/raceFlags.js'
import {
  RC_MODES,
  createRaceControlState,
  resetRaceControlState,
  stepRaceControl,
  skipRedFlag,
  recordImpactForRaceControl,
  recordExplosionEvent,
  noteStewardsIncident,
  getOverlayState,
} from './race/raceControl.js'
import {
  TYRE_EFFECT_CONFIG,
  loadTyreCompound,
  saveTyreCompound,
  validateTyreId,
  createTyreState,
  resetTyreState,
  stepTyreState,
  applyTyreGrip,
  computeTrackOffset,
} from './race/tyreModel.js'
import {
  loadChampionship,
  awardRacePoints,
  resetChampionship,
} from './race/championship.js'
import { buildGridSlots, DEFAULT_GRID_ROSTER } from './ai/gridConfig.js'
import { createAiDriver, shuffleAiPacePool, createSeededRng } from './ai/aiDriver.js'
import { createStandingsTracker } from './ai/standings.js'
import { createHud } from './ui/Hud.js'
import { createRaceOverlays } from './ui/RaceOverlays.js'
import { createTimingTower } from './ui/TimingTower.js'
import { createMainMenu } from './ui/MainMenu.js'
import { createRivalMarkers } from './ui/RivalMarkers.js'
import { createMinimap } from './ui/Minimap.js'
import { createSettingsPanel } from './ui/SettingsPanel.js'
import { createTouchMode } from './controls/touchMode.js'
import { createTouchControls } from './ui/TouchControls.js'

const loadingOverlay = document.getElementById('loading-overlay')
const loadingDetail = document.getElementById('loading-detail')
const runtimeOverlay = document.getElementById('runtime-overlay')
const runtimeTitle = document.getElementById('runtime-title')
const runtimeMessage = document.getElementById('runtime-message')
const runtimeReloadBtn = document.getElementById('runtime-reload')
runtimeReloadBtn?.addEventListener('click', () => location.reload())

let lastBootStage = 'Initializing game...'
let bootWatchdog = null
const clearBootWatchdog = () => {
  if (bootWatchdog !== null) {
    clearTimeout(bootWatchdog)
    bootWatchdog = null
  }
}
const setBootStage = (stage) => {
  lastBootStage = stage
  if (loadingDetail) loadingDetail.textContent = stage
}

const runtimeStatus = createRuntimeStatus({
  onChange(status) {
    if (status.state === RUNTIME_STATES.READY || status.state === RUNTIME_STATES.ERROR) {
      clearBootWatchdog()
    }
    if (loadingOverlay) loadingOverlay.hidden = status.state !== RUNTIME_STATES.LOADING
    if (runtimeOverlay) {
      const show = status.state === RUNTIME_STATES.ERROR || status.state === RUNTIME_STATES.CONTEXT_LOST
      runtimeOverlay.hidden = !show
      if (show) {
        if (runtimeTitle) runtimeTitle.textContent = status.title
        if (runtimeMessage) runtimeMessage.textContent = status.message
      }
    }
  },
})

bootWatchdog = setTimeout(() => {
  if (runtimeStatus.getState().state === RUNTIME_STATES.LOADING) {
    runtimeStatus.markError(`Startup timed out while: ${lastBootStage}`)
  }
}, 12000)

const onWindowError = (event) => {
  runtimeStatus.markError(event?.error || event?.message)
}
const onUnhandledRejection = (event) => {
  event?.preventDefault?.()
  runtimeStatus.markError(event?.reason)
}
addEventListener('error', onWindowError)
addEventListener('unhandledrejection', onUnhandledRejection)

function boot() {
setBootStage('Loading control settings...')
let controlSettings = loadControlSettings()
const getSettings = () => controlSettings
let contextLost = false
let firstFrameRendered = false
let release = () => {}

setBootStage('Initializing WebGL renderer...')

const renderer = createRenderer({
  qualityTier: controlSettings.qualityTier,
  onContextLost() {
    contextLost = true
    release()
    runtimeStatus.markContextLost()
  },
  onContextRestored() {
    contextLost = false
    applyQualitySettings(controlSettings.qualityTier)
    composer.setSize(innerWidth, innerHeight)
    runtimeStatus.markContextRestored()
  },
})
renderer.info.autoReset = false
const initialPreset = getQualityPreset(controlSettings.qualityTier)
const scene = new Scene()
scene.background = new Color(initialPreset.fogColor)
scene.fog = new Fog(initialPreset.fogColor, initialPreset.fogNear, initialPreset.fogFar)
const skyDome = createSkyDome({ radius: 1700, sunDirection: [28, 24, -32] })
scene.add(skyDome.mesh)
const sunGlare = createSunGlareSprite({ sunDirection: [28, 24, -32], distance: 1350, scale: 340 })
scene.add(sunGlare.sprite)
let envMap = null
const ensureEnvMap = () => {
  if (!envMap) envMap = createProceduralEnvMap(renderer)
  return envMap.texture
}
let cubeTarget = null
let cubeCamera = null
let cubePmrem = null
let dynamicEnvRT = null
let dynamicReflTimer = 0
let dynamicReflReady = false
const sunDirNorm = new Vector3(28, 24, -32).normalize()
const camFwdScratch = new Vector3()
const sunProjScratch = new Vector3()
const updateDynamicReflection = (force = false) => {
  const preset = getQualityPreset(controlSettings.qualityTier)
  if (!preset.dynamicReflections || contextLost) return
  if (!cubeTarget) {
    cubeTarget = new WebGLCubeRenderTarget(128, {
      generateMipmaps: true,
      minFilter: LinearMipmapLinearFilter,
    })
    cubeCamera = new CubeCamera(0.6, 1600, cubeTarget)
    cubePmrem = new PMREMGenerator(renderer)
  }
  if (!force && dynamicReflReady && dynamicReflTimer < 1.5) return
  dynamicReflTimer = 0
  dynamicReflReady = true
  const prevVis = view.chassis.visible
  view.setVisible(false)
  cubeCamera.position.set(car.body.position.x, car.body.position.y + 0.9, car.body.position.z)
  cubeCamera.update(renderer, scene)
  view.setVisible(prevVis)
  const nextRT = cubePmrem.fromCubemap(cubeTarget.texture)
  scene.environment = nextRT.texture
  dynamicEnvRT?.dispose?.()
  dynamicEnvRT = nextRT
}
scene.environment = initialPreset.envMap ? ensureEnvMap() : null
setBootStage('Building procedural textures...')
const maxAnisotropy = renderer.capabilities?.getMaxAnisotropy?.() ?? 1
const textureSet = createProceduralTextureSet({ qualityTier: controlSettings.qualityTier, maxAnisotropy })
const camera = new PerspectiveCamera(60, Math.max(1, innerWidth) / Math.max(1, innerHeight), 0.2, 2400)
const sun = new DirectionalLight(0xfff0d8, initialPreset.sunIntensity ?? 1.65)
sun.position.set(60, 36, -40)
sun.shadow.camera.near = 10
sun.shadow.camera.far = 280
sun.shadow.camera.left = -65
sun.shadow.camera.right = 65
sun.shadow.camera.top = 65
sun.shadow.camera.bottom = -65
sun.shadow.bias = -0.0004
sun.shadow.normalBias = 0.03
sun.shadow.radius = 2
sun.shadow.camera.updateProjectionMatrix()
const sunFar = new DirectionalLight(0xffffff, 0.35)
sunFar.position.set(60, 36, -40)
sunFar.shadow.camera.near = 10
sunFar.shadow.camera.far = 360
sunFar.shadow.camera.left = -125
sunFar.shadow.camera.right = 125
sunFar.shadow.camera.top = 125
sunFar.shadow.camera.bottom = -125
sunFar.shadow.bias = -0.0006
sunFar.shadow.normalBias = 0.04
sunFar.shadow.camera.updateProjectionMatrix()
sunFar.castShadow = false
const hemiLight = new HemisphereLight(0x9fc3e0, 0x2b363f, initialPreset.hemiIntensity ?? 1.35)
scene.add(hemiLight, sun, sun.target, sunFar, sunFar.target)

setBootStage('Creating circuit & physics...')
const world = createWorld()
const circuit = createCircuitData()
skyDome.mesh.position.set(circuit.bounds.centerX, 0, circuit.bounds.centerZ)
sunGlare.sprite.position.x += circuit.bounds.centerX
sunGlare.sprite.position.z += circuit.bounds.centerZ
const syncSunShadowTarget = (px, pz) => {
  sun.target.position.set(px, 0, pz)
  sun.position.set(px + 60, 36, pz - 40)
  sun.target.updateMatrixWorld()
  if (sunFar.castShadow) {
    sunFar.target.position.set(px, 0, pz)
    sunFar.position.set(px + 60, 36, pz - 40)
    sunFar.target.updateMatrixWorld()
  }
}
const circuitPhysics = createCircuitPhysics(world, circuit)
const circuitView = createCircuitView(circuit, { textureSet, qualityTier: controlSettings.qualityTier })
scene.add(circuitView.group)
const trackParticles = createTrackParticles(scene, { maxParticles: QUALITY_PRESETS.ultra.maxParticles })
const skidmarks = createSkidmarks(scene, { maxQuads: 192 })
const crashFx = createCrashFx(scene, { qualityTier: controlSettings.qualityTier })
let records = loadRecords()
let championship = loadChampionship()
let garageLoadout = loadGarageLoadout()
let currentTyre = loadTyreCompound()
if (garageLoadout.tyre !== currentTyre) {
  garageLoadout = saveGarageLoadout({ ...garageLoadout, tyre: currentTyre })
}
let currentMode = getGameMode(DEFAULT_MODE_ID)
let currentLaps = DEFAULT_LAP_COUNT
let currentAiCount = DEFAULT_AI_COUNT
let currentDifficulty = loadDifficulty()
let activeAiCount = currentMode.aiCount > 0 ? currentAiCount : 0
let inMenu = true

const isOffTrack = createOffTrackChecker(circuit)
const gridSlots = buildGridSlots(circuit, DEFAULT_GRID_ROSTER)
const raceSession = createRaceSession(circuit.checkpoints, {
  isOffTrack,
  totalLaps: currentLaps,
  modeLabel: currentMode.label,
  positionLabel: activeAiCount > 0 ? `P1/${1 + activeAiCount}` : 'P1/1',
  trackLimitsEnabled: currentMode.id === MODE_IDS.GRAND_PRIX,
})
setBootStage('Spawning cars...')
const car = createFormulaCar(world, applyGarageConfig(CAR, garageLoadout))
const START = [gridSlots[0].x, gridSlots[0].z, gridSlots[0].yaw]
car.reset(...START)
syncSunShadowTarget(START[0], START[2])
raceSession.seed(car.body.position.x, car.body.position.z)
const view = createCarView(
  scene,
  car.cfg,
  {
    ...gridSlots[0].livery,
    ...garageLoadout,
    code: gridSlots[0].code,
    compound: currentTyre,
  },
  { qualityTier: controlSettings.qualityTier, teamCarIndex: gridSlots[0].teamCarIndex },
)
const playerDamage = createDamageState()
const playerErs = createErsState()
const playerAero = createAeroState()
const playerTyre = createTyreState(currentTyre)
applyTyreGrip(car.vehicle, car.cfg, playerTyre)
const raceFlagState = createRaceFlagState()
const raceControl = createRaceControlState()
const rcOverlayScratch = getOverlayState(raceControl)
const safetyCar = createSafetyCarView(scene, circuit)
const playerFx = { dt: 0, overtakeActive: false, harvesting: false, damageStage: CRASH_STAGES.HEALTHY, medicalAlert: false }
const circuitPts = circuit.points
const getNearestCircuitRecovery = (px, pz) => {
  let best = 0
  let bestSq = Infinity
  for (let i = 0; i < circuitPts.length; i++) {
    const dx = px - circuitPts[i].x
    const dz = pz - circuitPts[i].z
    const dSq = dx * dx + dz * dz
    if (dSq < bestSq) {
      bestSq = dSq
      best = i
    }
  }
  const p = circuitPts[best]
  return { x: p.x, z: p.z, yaw: Math.atan2(p.tx, p.tz) }
}
let impactX = 0, impactY = 0, impactZ = 0, impactNx = 0, impactNy = 0.6, impactNz = 0
let impactLocalSide = 0, impactLocalDirZ = 1
const impactRelScratch = new Vec3(), impactRightScratch = new Vec3(), impactFwdScratch = new Vec3()
const RIGHT_AXIS = new Vec3(-1, 0, 0)
const readContactInfo = (body, e) => {
  const c = e?.contact
  if (c && c.bi && c.bj && c.ri && c.rj && c.ni) {
    if (c.bi === body) {
      impactX = body.position.x + c.ri.x
      impactY = body.position.y + c.ri.y
      impactZ = body.position.z + c.ri.z
      impactNx = c.ni.x
      impactNy = c.ni.y
      impactNz = c.ni.z
    } else {
      impactX = body.position.x + c.rj.x
      impactY = body.position.y + c.rj.y
      impactZ = body.position.z + c.rj.z
      impactNx = -c.ni.x
      impactNy = -c.ni.y
      impactNz = -c.ni.z
    }
  } else {
    impactX = body.position.x
    impactY = body.position.y + 0.35
    impactZ = body.position.z
    impactNx = 0
    impactNy = 0.7
    impactNz = 0
  }
  impactRelScratch.set(impactX - body.position.x, 0, impactZ - body.position.z)
  body.quaternion.vmult(RIGHT_AXIS, impactRightScratch)
  body.quaternion.vmult(FWD_AXIS, impactFwdScratch)
  impactLocalSide = impactRelScratch.dot(impactRightScratch)
  impactLocalDirZ = impactRelScratch.dot(impactFwdScratch) >= 0 ? 1 : -1
}

const maxAiCount = Math.max(0, gridSlots.length - 1)
const aiRacers = []
const standingStates = gridSlots.map((slot) => ({
  x: slot.x,
  z: slot.z,
  vx: 0,
  vz: 0,
  fx: Math.sin(slot.yaw),
  fz: Math.cos(slot.yaw),
  speed: 0,
  lap: 1,
  completedLaps: 0,
  checkpointsPassed: 0,
  progress: 0,
  damageStage: CRASH_STAGES.HEALTHY,
  offTrack: false,
  exploded: false,
  dnf: false,
  isPlayer: Boolean(slot.isPlayer),
  finished: false,
  finishTime: Infinity,
  rawFinishTime: Infinity,
  penaltySeconds: 0,
}))
const standingsByAiCount = new Map([[0, null]])
const activeAiRacersByCount = new Map([[0, []]])
const aiRivalListsByCount = new Map([[0, []]])
const activeStandingStatesByCount = new Map([[0, null]])

// Per-race seed for AI pace shuffle: deterministic/repeatable given the start
// value, different rival order across races as the counter increments.
let raceSeed = 0xC0FFEE

// Cap active AI DNFs so a Turn-1 pileup cannot wipe out the field. Beyond this,
// extra AI explosions are downgraded to heavy fire damage so the car keeps racing.
const MAX_AI_DNFS = 3

const ensureAiPool = (count) => {
  const target = Math.max(0, Math.min(maxAiCount, count))
  for (let i = aiRacers.length; i < target; i++) {
    const slot = gridSlots[i + 1]
    const aiCar = createFormulaCar(world)
    aiCar.reset(slot.x, slot.z, slot.yaw)
    const aiView = createCarView(
      scene,
      aiCar.cfg,
      slot.livery,
      { qualityTier: controlSettings.qualityTier, teamCarIndex: slot.teamCarIndex },
    )
    const aiDriver = createAiDriver(circuit, { ...slot.aiConfig, difficulty: currentDifficulty })
    const aiTracker = createLapTracker(circuit.checkpoints)
    aiTracker.seed(aiCar.body.position.x, aiCar.body.position.z)
    const aiDamage = createDamageState()
    const racer = {
      slot,
      car: aiCar,
      view: aiView,
      driver: aiDriver,
      tracker: aiTracker,
      damage: aiDamage,
      aero: createAeroState(),
      ers: createErsState(),
      fx: { dt: 0, overtakeActive: false, harvesting: false, damageStage: CRASH_STAGES.HEALTHY, medicalAlert: false },
      inWorld: true,
      dnf: false,
      dnfHideTimer: 0,
      removePending: false,
      prev: aiCar.body.position.clone(),
      prevQ: aiCar.body.quaternion.clone(),
      pos: aiCar.body.position.clone(),
      quat: aiCar.body.quaternion.clone(),
      pose: { x: slot.x, z: slot.z, yaw: slot.yaw, speed: 0 },
      finished: false,
      finishTime: Infinity,
    }
    aiCar.body.addEventListener('collide', (e) => {
      if (!racer.inWorld || inMenu || broadcastIntro.active || raceSession.state.phase !== RACE_PHASES.RUNNING) return
      const rawVel = e?.contact?.getImpactVelocityAlongNormal?.()
      const impactSpeed = Math.abs(Number(rawVel) || 0)
      const hit = applyCollisionDamage(aiDamage, impactSpeed, AI_DAMAGE_CONFIG)
      if (!hit.applied) return
      readContactInfo(aiCar.body, e)
      crashFx.emitImpact(impactX, impactY, impactZ, impactNx, impactNy, impactNz, hit.impactKind, Math.min(1, impactSpeed / 26))
      aiView.triggerImpact(Math.min(1, impactSpeed / 20), impactLocalSide, impactLocalDirZ)
      if (hit.exploded) {
        // DNF cap: spare the AI from removal once the field limit is reached so a
        // single pileup cannot wipe out the pack. Downgrade to heavy fire damage
        // (car keeps racing, smoking) instead of exploding.
        const activeDnfs = aiRacers.filter((r) => r.dnf).length
        if (activeDnfs >= MAX_AI_DNFS) {
          aiDamage.health = Math.max(aiDamage.health, AI_DAMAGE_CONFIG.fireThreshold + 1)
          aiDamage.stage = CRASH_STAGES.FIRE
          aiDamage.lastImpactSpeed = impactSpeed
          crashFx.emitImpact(impactX, impactY, impactZ, impactNx, impactNy, impactNz, 'heavy', Math.min(1, impactSpeed / 40))
          aiView.triggerImpact(Math.min(1, impactSpeed / 20), impactLocalSide, impactLocalDirZ)
          engineAudio.playExplosion?.(0.3)
        } else {
          racer.dnf = true
          racer.dnfHideTimer = 3.5
          racer.removePending = true
          racer.fx.medicalAlert = true
          recordExplosionEvent(raceControl, raceSession.state.totalTime)
          aiView.triggerExplosion()
          engineAudio.playExplosion?.(0.55)
        }
      }
    })
    aiRacers.push(racer)
  }
}

const ensureAiCountCaches = (count) => {
  if (count <= 0) return
  ensureAiPool(count)
  if (!standingsByAiCount.has(count)) {
    standingsByAiCount.set(count, createStandingsTracker(circuit, gridSlots.slice(0, 1 + count)))
  }
  if (!activeAiRacersByCount.has(count)) {
    activeAiRacersByCount.set(count, aiRacers.slice(0, count))
  }
  if (!activeStandingStatesByCount.has(count)) {
    activeStandingStatesByCount.set(count, standingStates.slice(0, 1 + count))
  }
  if (!aiRivalListsByCount.has(count)) {
    const lists = []
    for (let aiIdx = 0; aiIdx < count; aiIdx++) {
      lists.push(standingStates.slice(0, 1 + count).filter((_, sIdx) => sIdx !== aiIdx + 1))
    }
    aiRivalListsByCount.set(count, lists)
  }
}

const syncPlayerMetaToStandings = () => {
  const num = garageLoadout.number
  const color = garageLoadout.primary
  for (const tracker of standingsByAiCount.values()) {
    tracker?.setEntryMeta?.('player', { number: num, color })
  }
}
const applyPlayerGarage = (nextLoadout) => {
  garageLoadout = saveGarageLoadout(nextLoadout)
  currentTyre = saveTyreCompound(garageLoadout.tyre)
  car.applyConfig(applyGarageConfig(CAR, garageLoadout))
  applyTyreGrip(car.vehicle, car.cfg, playerTyre)
  view.setLoadout({
    ...garageLoadout,
    bodyType: getCarSpec(garageLoadout.carId).bodyType,
    code: gridSlots[0].code,
  })
  syncPlayerMetaToStandings()
}
if (activeAiCount > 0) ensureAiCountCaches(activeAiCount)
syncPlayerMetaToStandings()
const updateStandings = () => {
  const pState = raceSession.state
  if (activeAiCount === 0) {
    raceSession.state.standings = null
    raceSession.state.positionLabel = 'P1/1'
    return
  }
  const ps = standingStates[0]
  car.body.quaternion.vmult(FWD_AXIS, playerFwd)
  ps.x = car.body.position.x
  ps.z = car.body.position.z
  ps.vx = car.body.velocity.x
  ps.vz = car.body.velocity.z
  ps.fx = playerFwd.x
  ps.fz = playerFwd.z
  ps.speed = car.state.speed
  ps.lap = pState.currentLap
  ps.completedLaps = pState.completedLaps.length
  ps.checkpointsPassed = pState.checkpointsPassed
  ps.damageStage = playerDamage.stage
  ps.offTrack = Boolean(pState.offTrack)
  ps.exploded = playerDamage.stage === CRASH_STAGES.EXPLODED
  ps.dnf = false
  ps.finished = pState.phase === RACE_PHASES.FINISHED
  ps.penaltySeconds = pState.penaltySeconds || 0
  ps.rawFinishTime = ps.finished ? pState.totalTime : Infinity
  ps.finishTime = ps.finished ? (pState.totalTime + ps.penaltySeconds) : Infinity
  for (let i = 0; i < activeAiCount; i++) {
    const ai = aiRacers[i]
    const st = standingStates[i + 1]
    ai.car.body.quaternion.vmult(FWD_AXIS, aiFwd)
    st.x = ai.car.body.position.x
    st.z = ai.car.body.position.z
    st.vx = ai.car.body.velocity.x
    st.vz = ai.car.body.velocity.z
    st.fx = aiFwd.x
    st.fz = aiFwd.z
    st.speed = ai.car.state.speed
    st.lap = Math.min(pState.totalLaps, ai.tracker.state.lap)
    st.completedLaps = Math.max(0, ai.tracker.state.lap - 1)
    st.checkpointsPassed = ai.tracker.state.checkpointsPassed
    st.damageStage = ai.damage.stage
    st.offTrack = isOffTrack(st.x, st.z)
    st.exploded = ai.damage.stage === CRASH_STAGES.EXPLODED
    st.dnf = Boolean(ai.dnf)
    st.finished = !ai.dnf && ai.finished
    st.penaltySeconds = 0
    st.rawFinishTime = ai.finished ? ai.finishTime : Infinity
    st.finishTime = ai.finished ? ai.finishTime : Infinity
  }
  const activeStandings = standingsByAiCount.get(activeAiCount)
  if (!activeStandings) return
  raceSession.state.standings = activeStandings.update(standingStates)
  raceSession.state.positionLabel = activeStandings.playerPositionLabel
  const entries = activeStandings.entries
  for (let i = 0; i < 1 + activeAiCount; i++) {
    standingStates[i].progress = entries[i].progress
  }
}
updateStandings()
const chase = createChaseCamera(camera, { qualityTier: controlSettings.qualityTier })
const composer = createComposer(renderer, scene, camera, { qualityTier: controlSettings.qualityTier })
const applyQualitySettings = (tier) => {
  const preset = getQualityPreset(tier)
  renderer.applyQuality(preset.id)
  composer.setQuality(preset.id)
  chase.applyQuality(preset.id)
  scene.background.setHex(preset.fogColor)
  scene.fog.color.setHex(preset.fogColor)
  scene.fog.near = preset.fogNear
  scene.fog.far = preset.fogFar
  scene.environment = preset.envMap ? (preset.dynamicReflections && dynamicEnvRT ? dynamicEnvRT.texture : ensureEnvMap()) : null
  if (preset.dynamicReflections) {
    dynamicReflReady = false
    dynamicReflTimer = 10
  }
  sunGlare.setVisible(preset.sunGlare)
  textureSet.setQuality(preset.id, maxAnisotropy)
  circuitView.applyQuality(preset.id, textureSet)
  view.applyQuality(preset.id)
  for (let i = 0; i < aiRacers.length; i++) aiRacers[i].view.applyQuality(preset.id)
  trackParticles.setEnabled(preset.particles, preset.maxParticles)
  skidmarks.setEnabled(preset.skidmarks)
  crashFx.applyQuality(preset.id)
  sun.intensity = preset.sunIntensity ?? 1.65
  hemiLight.intensity = preset.hemiIntensity ?? 1.35
  sun.castShadow = preset.shadows
  const nearRange = preset.cascadedShadows ? 34 : 65
  if (sun.shadow.camera.right !== nearRange) {
    sun.shadow.camera.left = -nearRange
    sun.shadow.camera.right = nearRange
    sun.shadow.camera.top = nearRange
    sun.shadow.camera.bottom = -nearRange
    sun.shadow.camera.updateProjectionMatrix()
  }
  if (preset.shadows && sun.shadow.mapSize.x !== preset.shadowMapSize) {
    sun.shadow.mapSize.set(preset.shadowMapSize, preset.shadowMapSize)
    sun.shadow.map?.dispose?.()
    sun.shadow.map = null
    sun.shadow.needsUpdate = true
  }
  sunFar.castShadow = Boolean(preset.shadows && preset.cascadedShadows)
  if (sunFar.castShadow && sunFar.shadow.mapSize.x !== 1024) {
    sunFar.shadow.mapSize.set(1024, 1024)
    sunFar.shadow.map?.dispose?.()
    sunFar.shadow.map = null
    sunFar.shadow.needsUpdate = true
  }
}
applyQualitySettings(controlSettings.qualityTier)
const engineAudio = createEngineAudio({ getSettings, target: window })
const touch = createTouchSource()
const keyboard = createKeyboardSource(window, { getSettings })
const gamepad = createGamepadSource({
  target: window,
  getSettings,
  onDisconnect: () => controls.clear(),
})
const controls = createInput([keyboard, touch, gamepad], { getSettings })
const telemetry = createTelemetry()
const hud = createHud(document.getElementById('hud'))
const timingTower = createTimingTower(document.getElementById('timing-tower-root'), { maxRows: gridSlots.length })
const rivalMarkers = createRivalMarkers(document.getElementById('rival-markers-root'), { maxMarkers: maxAiCount, maxVisible: 5 })
const minimap = createMinimap(document.getElementById('minimap-root'), circuit)
const settingsPanel = createSettingsPanel(document.getElementById('settings'), {
  getSettings,
  onChange(next) {
    const prevTier = controlSettings.qualityTier
    controlSettings = saveControlSettings(next)
    if (controlSettings.qualityTier !== prevTier) applyQualitySettings(controlSettings.qualityTier)
    engineAudio.applySettings(controlSettings)
  },
  onReset() {
    const prevTier = controlSettings.qualityTier
    controlSettings = resetControlSettings()
    if (controlSettings.qualityTier !== prevTier) applyQualitySettings(controlSettings.qualityTier)
    engineAudio.applySettings(controlSettings)
    return controlSettings
  },
})
let touchControls = null, debugWanted = true
// never leave a pedal or the stick stuck when focus, pause, finish, or layout changes
release = () => { controls.clear(); touchControls?.release(); engineAudio.silence() }
const closeSettingsIfOpen = () => {
  const panel = document.getElementById('settings-panel')
  if (panel && !panel.hidden) document.getElementById('set-close')?.click()
}

const setActiveAiCount = (count) => {
  const next = Math.max(0, Math.min(maxAiCount, count))
  if (next > 0) ensureAiCountCaches(next)
  activeAiCount = next
  for (let i = 0; i < aiRacers.length; i++) {
    const ai = aiRacers[i]
    const enabled = i < next
    ai.view.setVisible(enabled)
    if (enabled && !ai.inWorld) {
      ai.car.vehicle.addToWorld(world)
      ai.inWorld = true
    } else if (!enabled && ai.inWorld) {
      ai.car.vehicle.removeFromWorld(world)
      ai.inWorld = false
      resetDamageState(ai.damage)
    }
  }
}

const resetPlayerTyre = () => {
  resetTyreState(playerTyre, currentTyre)
  applyTyreGrip(car.vehicle, car.cfg, playerTyre)
}
const resetCarToStart = () => {
  car.reset(...START)
  prev.copy(car.body.position); prevQ.copy(car.body.quaternion)
  resetDamageState(playerDamage)
  view.resetDamageVisuals()
  raceControl.medicalLedAlert = false
  resetAeroState(playerAero)
  chase.snap()
}
const resetAiGrid = (preserveDnf = false) => {
  const shuffledPaces =
    !preserveDnf && activeAiCount > 0 ? shuffleAiPacePool(activeAiCount, createSeededRng(raceSeed++)) : null
  for (let i = 0; i < activeAiCount; i++) {
    const ai = aiRacers[i]
    if (preserveDnf && ai.dnf) continue
    const s = ai.slot
    ai.dnf = false
    ai.dnfHideTimer = 0
    ai.removePending = false
    ai.fx.medicalAlert = false
    if (!ai.inWorld) {
      ai.car.vehicle.addToWorld(world)
      ai.inWorld = true
    }
    ai.view.setVisible(true)
    ai.car.reset(s.x, s.z, s.yaw)
    ai.prev.copy(ai.car.body.position)
    ai.prevQ.copy(ai.car.body.quaternion)
    resetDamageState(ai.damage)
    ai.view.resetDamageVisuals()
    resetAeroState(ai.aero)
    resetErsState(ai.ers)
    if (shuffledPaces) {
      ai.driver.setDifficulty(currentDifficulty, shuffledPaces[i])
    } else if (ai.driver.cfg.difficulty !== currentDifficulty) {
      ai.driver.setDifficulty(currentDifficulty)
    } else {
      ai.driver.reset()
    }
    ai.tracker.reset(true)
    ai.tracker.seed(ai.car.body.position.x, ai.car.body.position.z)
    ai.finished = false
    ai.finishTime = Infinity
  }
}
const broadcastIntro = createBroadcastIntro(camera)
const CIRCUIT_DISPLAY_NAME = 'CIRCUIT 01'
const toCssHex = (color, fallback = '#E1062C') => (
  typeof color === 'string' && color.length > 0
    ? color
    : (typeof color === 'number' && Number.isFinite(color)
      ? `#${(color & 0xffffff).toString(16).padStart(6, '0').toUpperCase()}`
      : fallback)
)
const syncAllViewsToBodies = () => {
  view.sync(car.body.position, car.body.quaternion, car.vehicle, car.state)
  for (let i = 0; i < activeAiCount; i++) {
    const ai = aiRacers[i]
    ai.view.sync(ai.car.body.position, ai.car.body.quaternion, ai.car.vehicle, ai.car.state)
  }
}
const handoffFromIntro = () => {
  release()
  lastCountdownCue = ''
  overlays.hideIntro(false)
  camera.fov = BASE_FOV
  camera.updateProjectionMatrix()
  view.sync(car.body.position, car.body.quaternion, car.vehicle, car.state)
  chase.snap()
  chase.update(view.chassis, 0, 0.016)
}
const cancelIntro = (immediate = true) => {
  if (broadcastIntro.active) broadcastIntro.cancel()
  overlays.hideIntro(immediate)
}
const skipIntro = () => {
  if (!broadcastIntro.active) return false
  return broadcastIntro.skip()
}
const beginIntro = (mode) => {
  const diffDef = getDifficultyDefinition(currentDifficulty)
  const playerSlot = gridSlots[0]
  syncAllViewsToBodies()
  broadcastIntro.start(mode, handoffFromIntro)
  broadcastIntro.step(0, car.body.position.x, car.body.position.y, car.body.position.z, START[2])
  overlays.showIntro({
    modeLabel: currentMode.label,
    circuitName: CIRCUIT_DISPLAY_NAME,
    meta: `${currentLaps} ${currentLaps === 1 ? 'LAP' : 'LAPS'} · ${activeAiCount} AI · ${diffDef?.label || 'MEDIUM'}`,
    position: raceSession.state.positionLabel.split('/')[0] || 'P1',
    number: garageLoadout.number ?? playerSlot.number ?? 1,
    code: playerSlot.code || 'APX',
    color: toCssHex(garageLoadout.primary ?? playerSlot.livery?.primary),
  })
}

const doRestart = () => {
  closeSettingsIfOpen()
  release()
  cancelIntro(true)
  lastCountdownCue = ''
  engineAudio.resetDebounce()
  trackParticles.clear()
  skidmarks.clear()
  crashFx.clear()
  resetCarToStart()
  resetPlayerTyre()
  resetErsState(playerErs)
  resetRaceFlagState(raceFlagState)
  resetRaceControlState(raceControl)
  safetyCar.update(false, 0, false, 0)
  resetAiGrid(false)
  standingsByAiCount.get(activeAiCount)?.reset()
  timingTower.reset()
  raceSession.restart(car.body.position.x, car.body.position.z)
  prevPhase = raceSession.state.phase
  syncPlayerMetaToStandings()
  updateStandings()
  if (activeAiCount > 0) {
    beginIntro(INTRO_MODES.SHORT)
  } else {
    syncAllViewsToBodies()
    camera.fov = BASE_FOV
    camera.updateProjectionMatrix()
    chase.snap()
    chase.update(view.chassis, 0, 0.016)
  }
}
const doPauseToggle = () => {
  if (inMenu) return
  if (broadcastIntro.active) {
    cancelIntro(true)
    camera.fov = BASE_FOV
    camera.updateProjectionMatrix()
    chase.snap()
    chase.update(view.chassis, 0, 0.016)
  }
  if (raceSession.togglePause()) {
    crashFx.clear()
    release()
  }
}
const openMainMenu = () => {
  closeSettingsIfOpen()
  release()
  cancelIntro(true)
  trackParticles.clear()
  skidmarks.clear()
  crashFx.clear()
  resetCarToStart()
  resetPlayerTyre()
  resetErsState(playerErs)
  resetRaceFlagState(raceFlagState)
  resetRaceControlState(raceControl)
  safetyCar.update(false, 0, false, 0)
  setActiveAiCount(0)
  timingTower.reset()
  timingTower.update(null, null, false, null)
  menuOrbitTime = 0
  inMenu = true
  document.body.classList.add('in-menu')
  overlays.setMenuOpen(true)
  rivalMarkers.hideAll()
  minimap.update(null, null, false)
  mainMenu.show(records, championship)
}
const startMode = (modeId, lapCount, aiCount = currentAiCount, difficultyId = currentDifficulty, tyreId = currentTyre) => {
  closeSettingsIfOpen()
  release()
  cancelIntro(true)
  lastCountdownCue = ''
  engineAudio.resetDebounce()
  trackParticles.clear()
  skidmarks.clear()
  crashFx.clear()
  currentMode = getGameMode(modeId)
  currentLaps = validateLapCount(lapCount)
  currentAiCount = validateAiCount(aiCount)
  currentDifficulty = saveDifficulty(difficultyId)
  currentTyre = saveTyreCompound(tyreId)
  view.setCompound(currentTyre)
  setActiveAiCount(currentMode.aiCount > 0 ? currentAiCount : 0)
  resetCarToStart()
  resetPlayerTyre()
  resetErsState(playerErs)
  resetRaceFlagState(raceFlagState)
  resetRaceControlState(raceControl)
  safetyCar.update(false, 0, false, 0)
  resetAiGrid(false)
  standingsByAiCount.get(activeAiCount)?.reset()
  timingTower.reset()
  raceSession.configure({
    totalLaps: currentLaps,
    modeLabel: currentMode.label,
    positionLabel: activeAiCount > 0 ? `P1/${1 + activeAiCount}` : 'P1/1',
    trackLimitsEnabled: currentMode.id === MODE_IDS.GRAND_PRIX,
  })
  raceSession.restart(car.body.position.x, car.body.position.z)
  prevPhase = raceSession.state.phase
  syncPlayerMetaToStandings()
  updateStandings()
  inMenu = false
  document.body.classList.remove('in-menu')
  mainMenu.hide()
  overlays.setMenuOpen(false)
  if (activeAiCount > 0) {
    beginIntro(INTRO_MODES.FULL)
  } else {
    camera.fov = BASE_FOV
    camera.updateProjectionMatrix()
    syncAllViewsToBodies()
    chase.snap()
    chase.update(view.chassis, 0, 0.016)
  }
}
const overlays = createRaceOverlays(document.getElementById('overlays'), {
  onPauseToggle: doPauseToggle,
  onResume() {
    closeSettingsIfOpen()
    raceSession.resume()
  },
  onRestart: doRestart,
  onOpenControls() {
    settingsPanel.open()
  },
  onMainMenu: openMainMenu,
  onSkipIntro: skipIntro,
  onSkipRedFlag: () => skipRedFlag(raceControl),
})
document.body.classList.toggle('in-menu', inMenu)
overlays.setMenuOpen(inMenu)
const mainMenu = createMainMenu(document.getElementById('main-menu-root'), {
  initialMode: currentMode.id,
  initialLaps: currentLaps,
  initialAiCount: currentAiCount,
  initialDifficulty: currentDifficulty,
  initialTyre: currentTyre,
  initialGarage: garageLoadout,
  initialRecords: records,
  initialChampionship: championship,
  onPlay: startMode,
  onDifficultyChange(difficultyId) {
    currentDifficulty = saveDifficulty(difficultyId)
  },
  onTyreChange(tyreId) {
    currentTyre = saveTyreCompound(validateTyreId(tyreId))
    garageLoadout = saveGarageLoadout({ ...garageLoadout, tyre: currentTyre })
    view.setCompound(currentTyre)
    resetPlayerTyre()
  },
  onGarageChange(nextLoadout) {
    applyPlayerGarage(nextLoadout)
    resetPlayerTyre()
  },
  onResetChampionship() {
    championship = resetChampionship()
    return championship
  },
  onOpenControls() {
    settingsPanel.open()
  },
})

const touchMode = createTouchMode({
  target: window,
  matches: (q) => matchMedia(q).matches,
  onShow() {
    document.body.classList.add('touch')
    debugWanted = !hud.debug.hidden
    hud.debug.hidden = true
    touchControls = createTouchControls(document.getElementById('touch'), touch)
    timingTower.resize()
    minimap.resize()
  },
  onHide() {
    document.body.classList.remove('touch')
    hud.debug.hidden = !debugWanted
    touchControls.destroy()
    touchControls = null
    timingTower.resize()
    minimap.resize()
  },
})
document.body.classList.toggle('mobile', touchMode.mobile)
for (const type of ['blur', 'pagehide', 'orientationchange']) addEventListener(type, release)
document.addEventListener('visibilitychange', () => document.hidden && release())
let disposed = false
const dispose = () => {
  if (disposed) return
  disposed = true
  cancelIntro(true)
  clearBootWatchdog()
  removeEventListener('error', onWindowError)
  removeEventListener('unhandledrejection', onUnhandledRejection)
  removeEventListener('resize', onResize)
  removeEventListener('keydown', onGlobalKeydown)
  renderer.disposeContextListeners?.()
  engineAudio.dispose()
  composer.dispose()
  trackParticles.dispose()
  skidmarks.dispose()
  crashFx.dispose()
  textureSet.dispose()
  dynamicEnvRT?.dispose()
  cubeTarget?.dispose()
  cubePmrem?.dispose()
  envMap?.dispose()
  sunGlare.dispose()
  skyDome.dispose()
  circuitView.dispose()
  safetyCar.dispose()
  view.dispose()
  timingTower.destroy()
  rivalMarkers.destroy()
  minimap.destroy()
  overlays.destroy()
  for (let i = 0; i < aiRacers.length; i++) aiRacers[i].view.dispose()
}
window.dispose = dispose
addEventListener('beforeunload', dispose)
const onGlobalKeydown = (e) => {
  if (e.repeat || e.ctrlKey || e.metaKey) return
  if (!inMenu && raceControl.mode === RC_MODES.RED_FLAG && (e.code === 'Space' || e.code === 'Enter')) {
    e.preventDefault()
    e.stopPropagation()
    skipRedFlag(raceControl)
    return
  }
  if (!inMenu && broadcastIntro.active && (e.code === 'Space' || e.code === 'Enter')) {
    e.preventDefault()
    e.stopPropagation()
    skipIntro()
    return
  }
  if (e.code === 'Escape' || e.code === 'KeyP') {
    e.preventDefault()
    doPauseToggle()
  }
}
addEventListener('keydown', onGlobalKeydown)

let input = controls.read()
const GATED_INPUT = { throttle: 0, brake: 1, steer: 0, handbrake: false, overtake: false, reset: false, allowReverse: false, source: '' }
const CRASH_CUT_INPUT = { throttle: 0, brake: 0.65, steer: 0, handbrake: false, overtake: false, reset: false, allowReverse: false, source: '' }
const GATED_AI_INPUT = { throttle: 0, brake: 1, steer: 0, handbrake: false, overtake: false, reset: false, allowReverse: false, source: 'ai' }
const CRASH_CUT_AI_INPUT = { throttle: 0, brake: 0.65, steer: 0, handbrake: false, overtake: false, reset: false, allowReverse: false, source: 'ai' }
const FWD_AXIS = new Vec3(0, 0, 1)
const playerFwd = new Vec3(0, 0, 1)
const aiFwd = new Vec3()
const aeroFwdScratch = new Vec3()
const aeroForceScratch = new Vec3()
const ersFwdScratch = new Vec3()
const ersForceScratch = new Vec3()
const playerEgoScratch = { x: 0, z: 0, fx: 0, fz: 1, speed: 0, steer: 0, yawRate: 0, exploded: false }
const aiEgoScratch = { x: 0, z: 0, fx: 0, fz: 1, speed: 0, steer: 0, yawRate: 0, exploded: false }
const ersInScratch = { wantOvertake: false, throttle: 0, brake: 0, speed: 0, racing: false, disabled: false, regenMult: 1 }
const tyreInScratch = { speed: 0, brake: 0, steer: 0, offTrack: false, offLine: false, circuitLength: circuit.length, racing: false }
const flagCtxScratch = {
  phase: 'countdown',
  totalTime: 0,
  currentLap: 1,
  totalLaps: 3,
  playerDamageStage: CRASH_STAGES.HEALTHY,
  playerSpeed: 0,
  playerProgress: 0,
  playerLap: 1,
  playerCompletedLaps: 0,
  playerX: 0,
  playerZ: 0,
  playerFx: 0,
  playerFz: 1,
  rivals: null,
  circuitLength: circuit.length,
}
let activeInput = GATED_INPUT
let prevPhase = raceSession.state.phase
let lastCountdownCue = ''
const audioTickOpts = { active: false, slipstream: 0, overtake: false }
car.body.addEventListener('collide', (e) => {
  if (inMenu || broadcastIntro.active || raceSession.state.phase !== RACE_PHASES.RUNNING) return
  const rawVel = e?.contact?.getImpactVelocityAlongNormal?.()
  const impactSpeed = Math.abs(Number(rawVel) || 0)
  const intensity = engineAudio.playCollision(impactSpeed)
  const hit = applyCollisionDamage(playerDamage, impactSpeed)
  if (impactSpeed > 0.5) {
    readContactInfo(car.body, e)
    recordImpactForRaceControl(raceControl, impactSpeed)
    const otherBody = e?.contact?.bi === car.body ? e?.contact?.bj : e?.contact?.bi
    if (activeAiCount > 0 && otherBody) {
      let hitAi = false
      for (let i = 0; i < activeAiCount; i++) {
        if (aiRacers[i].car.body === otherBody) { hitAi = true; break }
      }
      if (hitAi) {
        noteStewardsIncident(raceControl.stewards, {
          isGrandPrix: true,
          racing: true,
          closingSpeed: impactSpeed,
          playerBehind: impactLocalDirZ > 0,
          sideSlam: Math.abs(impactLocalSide) > 0.35,
        })
      }
    }
  }
  if (hit.applied) {
    crashFx.emitImpact(impactX, impactY, impactZ, impactNx, impactNy, impactNz, hit.impactKind, Math.min(1, impactSpeed / 26))
    view.triggerImpact(Math.min(1, impactSpeed / 20), impactLocalSide, impactLocalDirZ)
    if (hit.exploded) {
      recordExplosionEvent(raceControl, raceSession.state.totalTime)
      view.triggerExplosion()
      chase.triggerCrashCam(1.85)
      overlays.triggerHitFlash(1.0)
      engineAudio.playExplosion?.(1.0)
      return
    }
  }
  if (intensity) {
    chase.addShake(intensity * 0.65)
    overlays.triggerHitFlash(intensity * 0.7)
  }
})
const prev = car.body.position.clone(), prevQ = car.body.quaternion.clone()
const pos = prev.clone(), quat = prevQ.clone()
const stepper = createStepper(FIXED_STEP, (dt) => {
  prev.copy(car.body.position); prevQ.copy(car.body.quaternion)
  const isRunning = raceSession.state.phase === RACE_PHASES.RUNNING
  if (isRunning && stepDamageState(playerDamage, dt)) {
    const rec = getNearestCircuitRecovery(car.body.position.x, car.body.position.z)
    car.reset(rec.x, rec.z, rec.yaw)
    prev.copy(car.body.position); prevQ.copy(car.body.quaternion)
    raceControl.medicalLedAlert = false
    view.triggerRecoveryGhost(1.2)
    chase.snap()
    crashFx.clear()
  }
  car.update(playerDamage.stage === CRASH_STAGES.EXPLODED ? CRASH_CUT_INPUT : activeInput, dt)
  const activeStandingsList = activeAiCount > 0 ? activeStandingStatesByCount.get(activeAiCount) : null
  if (isRunning) {
    car.body.quaternion.vmult(FWD_AXIS, playerFwd)
    if (activeStandingsList) {
      playerEgoScratch.x = car.body.position.x
      playerEgoScratch.z = car.body.position.z
      playerEgoScratch.fx = playerFwd.x
      playerEgoScratch.fz = playerFwd.z
      playerEgoScratch.speed = car.state.speed
      playerEgoScratch.steer = car.state.steer
      playerEgoScratch.yawRate = car.body.angularVelocity.y
      playerEgoScratch.exploded = playerDamage.stage === CRASH_STAGES.EXPLODED
      evaluateAeroEffects(playerEgoScratch, activeStandingsList, playerAero, 0)
      applyAeroForce(car.body, playerAero, aeroFwdScratch, aeroForceScratch)
    } else {
      resetAeroState(playerAero)
    }
    ersInScratch.wantOvertake = Boolean(activeInput.overtake)
    ersInScratch.throttle = car.state.throttle
    ersInScratch.brake = car.state.brake
    ersInScratch.speed = car.state.speed
    ersInScratch.racing = true
    ersInScratch.disabled = playerDamage.stage === CRASH_STAGES.EXPLODED
    ersInScratch.regenMult = resolveErsRegenMultiplier(garageLoadout)
    stepErsState(playerErs, ersInScratch, dt)
    applyErsBoost(car.body, playerErs, ersFwdScratch, ersForceScratch)
    const trackOffset = computeTrackOffset(circuit, car.body.position.x, car.body.position.z)
    tyreInScratch.speed = car.state.speed
    tyreInScratch.brake = car.state.brake
    tyreInScratch.steer = car.state.steer
    tyreInScratch.offTrack = trackOffset > circuit.kerbOffset
    tyreInScratch.offLine = trackOffset > circuit.halfWidth * TYRE_EFFECT_CONFIG.offLineRatio
    tyreInScratch.circuitLength = circuit.length
    tyreInScratch.racing = true
    stepTyreState(playerTyre, tyreInScratch, dt)
    applyTyreGrip(car.vehicle, car.cfg, playerTyre)
    if (playerTyre.vibration > 0.01) chase.addShake(playerTyre.vibration)
  } else {
    resetAeroState(playerAero)
    ersInScratch.racing = false
    stepErsState(playerErs, ersInScratch, dt)
    tyreInScratch.racing = false
    stepTyreState(playerTyre, tyreInScratch, dt)
    applyTyreGrip(car.vehicle, car.cfg, playerTyre)
  }
  if (activeAiCount > 0) {
    const rivalLists = aiRivalListsByCount.get(activeAiCount)
    for (let i = 0; i < activeAiCount; i++) {
      const ai = aiRacers[i]
      if (ai.removePending && ai.inWorld) {
        ai.car.vehicle.removeFromWorld(world)
        ai.inWorld = false
        ai.removePending = false
      }
      if (ai.dnf) {
        if (ai.dnfHideTimer > 0) {
          ai.dnfHideTimer = Math.max(0, ai.dnfHideTimer - dt)
          if (ai.dnfHideTimer <= 0) ai.view.setVisible(false)
        }
        continue
      }
      ai.prev.copy(ai.car.body.position)
      ai.prevQ.copy(ai.car.body.quaternion)
      if (isRunning && stepDamageState(ai.damage, dt)) {
        const rec = ai.driver.getRecoveryPose(ai.car.body.position.x, ai.car.body.position.z)
        ai.car.reset(rec.x, rec.z, rec.yaw)
        ai.prev.copy(ai.car.body.position)
        ai.prevQ.copy(ai.car.body.quaternion)
        ai.fx.medicalAlert = false
        ai.view.triggerRecoveryGhost(1.2)
        ai.tracker.seed(ai.car.body.position.x, ai.car.body.position.z)
      }
      let aiInput = GATED_AI_INPUT
      if (isRunning && !ai.finished) {
        if (ai.damage.stage === CRASH_STAGES.EXPLODED) {
          aiInput = CRASH_CUT_AI_INPUT
        } else {
          ai.car.body.quaternion.vmult(FWD_AXIS, aiFwd)
          ai.pose.x = ai.car.body.position.x
          ai.pose.z = ai.car.body.position.z
          ai.pose.yaw = Math.atan2(aiFwd.x, aiFwd.z)
          ai.pose.speed = ai.car.state.speed
          aiInput = ai.driver.update(ai.pose, rivalLists[i], dt)
          if (aiInput.reset) {
            const rec = ai.driver.getRecoveryPose(ai.pose.x, ai.pose.z)
            ai.car.reset(rec.x, rec.z, rec.yaw)
            ai.prev.copy(ai.car.body.position)
            ai.prevQ.copy(ai.car.body.quaternion)
            ai.tracker.seed(ai.car.body.position.x, ai.car.body.position.z)
            aiInput = GATED_AI_INPUT
          } else if (raceControl.aiPaceMult < 0.99) {
            const capSpeed = 68 * raceControl.aiPaceMult
            if (raceControl.aiPaceMult <= 0.01) {
              aiInput.throttle = 0
              aiInput.brake = 0.85
            } else if (ai.car.state.speed > capSpeed) {
              aiInput.throttle = 0
              aiInput.brake = Math.max(aiInput.brake, 0.35)
            } else {
              aiInput.throttle *= raceControl.aiPaceMult
            }
          }
        }
      }
      ai.car.update(aiInput, dt)
      if (isRunning && !ai.finished && ai.damage.stage !== CRASH_STAGES.EXPLODED) {
        ai.car.body.quaternion.vmult(FWD_AXIS, aiFwd)
        if (activeStandingsList) {
          aiEgoScratch.x = ai.car.body.position.x
          aiEgoScratch.z = ai.car.body.position.z
          aiEgoScratch.fx = aiFwd.x
          aiEgoScratch.fz = aiFwd.z
          aiEgoScratch.speed = ai.car.state.speed
          aiEgoScratch.steer = ai.car.state.steer
          aiEgoScratch.yawRate = ai.car.body.angularVelocity.y
          aiEgoScratch.exploded = false
          evaluateAeroEffects(aiEgoScratch, activeStandingsList, ai.aero, i + 1)
          applyAeroForce(ai.car.body, ai.aero, aeroFwdScratch, aeroForceScratch)
        }
        ersInScratch.wantOvertake = false
        ersInScratch.throttle = ai.car.state.throttle
        ersInScratch.brake = ai.car.state.brake
        ersInScratch.speed = ai.car.state.speed
        ersInScratch.racing = true
        ersInScratch.disabled = false
        ersInScratch.regenMult = 1
        stepErsState(ai.ers, ersInScratch, dt)
      } else {
        resetAeroState(ai.aero)
      }
    }
  }
  world.step(dt)
  if (isRunning) {
    telemetry.step(car.state, dt)
    if (activeAiCount > 0) {
      for (let i = 0; i < activeAiCount; i++) {
        const ai = aiRacers[i]
        if (!ai.finished && !ai.dnf) {
          const tState = ai.tracker.step(ai.car.body.position.x, ai.car.body.position.z, dt)
          if (tState.lapJustCompleted && tState.lap - 1 >= raceSession.state.totalLaps) {
            ai.finished = true
            ai.finishTime = raceSession.state.totalTime
          }
        }
      }
    }
  }
  raceSession.step(car.body.position.x, car.body.position.z, dt)
  if (raceSession.state.lapJustCompleted) {
    const lastEntry = raceSession.state.completedLaps[raceSession.state.completedLaps.length - 1]
    engineAudio.playLapComplete(Boolean(lastEntry?.valid))
    if (lastEntry && lastEntry.valid) {
      const saved = recordLapTime(currentMode.id, lastEntry.time, true)
      records = saved.records
      if (saved.updated) mainMenu.updateRecords(records)
    }
  }
  updateStandings()
  const pSess = raceSession.state
  flagCtxScratch.phase = pSess.phase
  flagCtxScratch.totalTime = pSess.totalTime
  flagCtxScratch.currentLap = pSess.currentLap
  flagCtxScratch.totalLaps = pSess.totalLaps
  flagCtxScratch.playerDamageStage = playerDamage.stage
  flagCtxScratch.playerSpeed = car.state.speed
  flagCtxScratch.playerProgress = standingStates[0].progress
  flagCtxScratch.playerLap = pSess.currentLap
  flagCtxScratch.playerCompletedLaps = pSess.completedLaps.length
  flagCtxScratch.playerX = car.body.position.x
  flagCtxScratch.playerZ = car.body.position.z
  flagCtxScratch.playerFx = standingStates[0].fx
  flagCtxScratch.playerFz = standingStates[0].fz
  flagCtxScratch.rivals = activeStandingsList
  flagCtxScratch.isGrandPrix = activeAiCount > 0
  stepRaceFlags(flagCtxScratch, raceFlagState, dt)
  stepRaceControl(raceControl, flagCtxScratch, dt)
  if (raceControl.stewards.pendingPenalty > 0) {
    raceSession.addPenalty(raceControl.stewards.pendingPenalty)
  }
  if (raceControl.redFlagRestartPending) {
    release()
    crashFx.clear()
    resetCarToStart()
    resetAiGrid(true)
    raceSession.triggerStandingRestart()
    prevPhase = raceSession.state.phase
  }
  getOverlayState(raceControl, rcOverlayScratch)
})

const onResize = () => {
  const w = Math.max(1, innerWidth)
  const h = Math.max(1, innerHeight)
  camera.aspect = w / h
  camera.updateProjectionMatrix()
  renderer.setSize(w, h)
  composer.setSize(w, h)
  timingTower.resize()
  minimap.resize()
}
addEventListener('resize', onResize)

let frameMs = 16.7, debugAge = 1, windElapsed = 0, menuOrbitTime = 0
const updateLobbyCamera = (dt) => {
  menuOrbitTime += dt
  const p = view.chassis.position
  const aspect = Math.max(0.5, camera.aspect || 1)
  const dist = aspect < 1 ? 5.3 / Math.sqrt(aspect) : 5.4
  const height = aspect < 1 ? 2.15 : 1.75
  const yaw = START[2] + 0.58 + menuOrbitTime * 0.14
  const sinY = Math.sin(yaw)
  const cosY = Math.cos(yaw)
  const rightShift = aspect < 1 ? 0.15 : 1.35
  camera.position.set(p.x + sinY * dist, p.y + height, p.z + cosY * dist)
  camera.lookAt(p.x + cosY * rightShift, p.y + 0.45, p.z - sinY * rightShift)
  if (Math.abs(camera.fov - 52) > 0.05) {
    camera.fov = 52
    camera.updateProjectionMatrix()
  }
}
startLoop(renderer, (dt) => {
  if (contextLost || runtimeStatus.getState().state === RUNTIME_STATES.ERROR) return
  input = controls.read()
  const phase = raceSession.state.phase
  if (!inMenu && !broadcastIntro.active && phase === RACE_PHASES.RUNNING && input.reset) {
    crashFx.clear()
    resetCarToStart()
    view.triggerRecoveryGhost(1.2)
    playerTyre.lockupTimer = 0
    playerTyre.vibration = 0
    raceSession.resetCurrentLap(car.body.position.x, car.body.position.z)
  }
  if (!inMenu && phase !== RACE_PHASES.PAUSED) {
    if (broadcastIntro.active) {
      activeInput = GATED_INPUT
      syncAllViewsToBodies()
      broadcastIntro.step(dt, car.body.position.x, car.body.position.y, car.body.position.z, START[2])
    } else {
      activeInput = phase === RACE_PHASES.RUNNING ? input : GATED_INPUT
      const alpha = stepper(dt)
      if (prevPhase !== RACE_PHASES.FINISHED && raceSession.state.phase === RACE_PHASES.FINISHED) {
        release()
        engineAudio.playFinishCue()
        const penSec = raceSession.state.penaltySeconds || 0
        if (activeAiCount > 0 && raceSession.state.standings) {
          const { awardedById, championship: nextChamp } = awardRacePoints(raceSession.state.standings)
          championship = nextChamp
          for (let i = 0; i < raceSession.state.standings.length; i++) {
            const row = raceSession.state.standings[i]
            row.pointsEarned = awardedById[row.id] ?? 0
          }
          mainMenu.updateChampionship(championship)
        }
        const playerStanding = raceSession.state.standings?.find((r) => r.isPlayer)
        const saved = recordSessionResult(currentMode.id, {
          lapCount: currentLaps,
          totalTime: raceSession.state.totalTime + penSec,
          bestLapTime: raceSession.state.bestLapTime,
          validLaps: raceSession.state.validLaps,
          position: playerStanding?.position ?? 1,
        })
        records = saved.records
        if (saved.updated) mainMenu.updateRecords(records)
      }
      prev.lerp(car.body.position, alpha, pos)
      prevQ.slerp(car.body.quaternion, alpha, quat)
      playerFx.dt = dt
      playerFx.overtakeActive = playerErs.active
      playerFx.harvesting = playerErs.harvesting || (car.state.throttle < 0.08 && car.state.speed >= 22)
      playerFx.damageStage = playerDamage.stage
      playerFx.medicalAlert = Boolean(raceControl.medicalLedAlert)
      view.sync(pos, quat, car.vehicle, car.state, playerFx)
      if (activeAiCount > 0) {
        for (let i = 0; i < activeAiCount; i++) {
          const ai = aiRacers[i]
          ai.prev.lerp(ai.car.body.position, alpha, ai.pos)
          ai.prevQ.slerp(ai.car.body.quaternion, alpha, ai.quat)
          ai.fx.dt = dt
          ai.fx.overtakeActive = ai.ers.active
          ai.fx.harvesting = ai.ers.harvesting || (ai.car.state.throttle < 0.08 && ai.car.state.speed >= 22)
          ai.fx.damageStage = ai.damage.stage
          ai.view.sync(ai.pos, ai.quat, ai.car.vehicle, ai.car.state, ai.fx)
        }
      }
      chase.update(view.chassis, car.state.kmh, dt, { brake: car.state.brake, throttle: car.state.throttle, offTrack: Boolean(isOffTrack(car.body.position.x, car.body.position.z)) })
    }
  } else if (inMenu) {
    view.sync(car.body.position, car.body.quaternion, car.vehicle, car.state)
    updateLobbyCamera(dt)
  }
  if (sun.castShadow) {
    syncSunShadowTarget(car.body.position.x, car.body.position.z)
  }
  prevPhase = raceSession.state.phase
  const introActiveNow = broadcastIntro.active
  const cdCue = (!inMenu && !introActiveNow && raceSession.state.phase !== RACE_PHASES.PAUSED && raceSession.state.phase !== RACE_PHASES.FINISHED)
    ? (raceSession.state.countdownDisplay || '')
    : ''
  if (cdCue !== lastCountdownCue) {
    lastCountdownCue = cdCue
    if (cdCue) engineAudio.playCountdownBeep(cdCue)
  }
  audioTickOpts.active = !inMenu && !introActiveNow && raceSession.state.phase === RACE_PHASES.RUNNING
  audioTickOpts.slipstream = playerAero.active ? playerAero.strength : 0
  audioTickOpts.overtake = playerErs.active
  engineAudio.update(car.state, audioTickOpts)
  touchControls?.syncOvertake?.(playerErs)
  if (audioTickOpts.active) {
    const offTrackNow = isOffTrack(car.body.position.x, car.body.position.z)
    trackParticles.emitCarEffects(car, offTrackNow, dt)
    skidmarks.emitFromCar(car, offTrackNow)
    crashFx.emitCarDamage(car, playerDamage, dt)
    for (let i = 0; i < activeAiCount; i++) {
      crashFx.emitCarDamage(aiRacers[i].car, aiRacers[i].damage, dt)
    }
    crashFx.update(dt)
  }

  windElapsed += dt
  frameMs += (dt * 1000 - frameMs) * 0.05
  circuitView.updateWind(windElapsed)
  skyDome.update(windElapsed)
  circuitView.updateCrowd(dt)
  circuitView.updateStartLights(inMenu || introActiveNow ? null : raceSession.state)
  const activeRaceView = !inMenu && !introActiveNow && phase !== RACE_PHASES.PAUSED && phase !== RACE_PHASES.FINISHED
  const showFlagBanner = !inMenu && !introActiveNow && phase !== RACE_PHASES.PAUSED
  safetyCar.update(activeRaceView && rcOverlayScratch.scVisible, raceControl.scArcS, rcOverlayScratch.scInThisLap, dt)
  hud.update(car.state, controls.last, raceSession.state, car.cfg.maxRpm, audioTickOpts.active ? playerDamage : null, playerErs, audioTickOpts.active ? playerAero : null, playerTyre)
  overlays.update(raceSession.state, introActiveNow, showFlagBanner ? raceFlagState : null, showFlagBanner ? rcOverlayScratch : null)
  settingsPanel.updateActiveDevice(controls.last, gamepad.connected)
  if (inMenu) mainMenu.updateActiveDevice(controls.last, gamepad.connected)
  const activeAiList = activeAiCount > 0 ? activeAiRacersByCount.get(activeAiCount) : null
  timingTower.update(raceSession.state.standings, raceSession.state, activeRaceView && activeAiCount > 0, raceFlagState, rcOverlayScratch)
  rivalMarkers.update(activeAiList, raceSession.state.standings, camera, innerWidth, innerHeight, activeRaceView && activeAiCount > 0)
  minimap.update(car.body.position, activeAiList, !inMenu && !introActiveNow && phase !== RACE_PHASES.FINISHED)
  debugAge += dt
  if (!hud.debug.hidden && debugAge > 0.1) {
    debugAge = 0
    const t = telemetry.values, p = car.body.position
    hud.debug.textContent = [
      `frame ${frameMs.toFixed(1)} ms  draws ${renderer.info.render.calls}`,
      `pos ${p.x.toFixed(1)} ${p.y.toFixed(2)} ${p.z.toFixed(1)}`,
      `steer ${(car.state.steerAngle * 57.3).toFixed(1)} deg  yaw ${car.body.angularVelocity.y.toFixed(2)} rad/s`,
      `load N ${car.vehicle.wheelInfos.map((w) => Math.round(w.suspensionForce)).join(' ')}`,
      `0-100 ${t.zeroTo100 ? t.zeroTo100.toFixed(2) + ' s' : '-'}  top ${Math.round(t.top)}`,
    ].join('\n')
  }
  renderer.info.reset()
  if (!firstFrameRendered) setBootStage('Rendering first frame...')
  if (controlSettings.qualityTier === 'ultra') {
    dynamicReflTimer += dt
    if (!dynamicReflReady) updateDynamicReflection(true)
    else if (inMenu && dynamicReflTimer >= 2.2) updateDynamicReflection(false)
    else if (!inMenu && dynamicReflTimer >= 1.5) updateDynamicReflection(false)

    camera.getWorldDirection(camFwdScratch)
    const sunAlign = Math.max(0, camFwdScratch.dot(sunDirNorm))
    sunProjScratch.copy(camera.position).addScaledVector(sunDirNorm, 400).project(camera)
    composer.setFrameParams({
      timeSec: windElapsed,
      kmh: inMenu ? 0 : car.state.kmh,
      sunAlign,
      sunUvX: sunProjScratch.x * 0.5 + 0.5,
      sunUvY: sunProjScratch.y * 0.5 + 0.5,
    })
  }
  try {
    composer.render(dt)
  } catch (err) {
    runtimeStatus.markError(err)
    return
  }
  if (!firstFrameRendered) {
    firstFrameRendered = true
    runtimeStatus.markReady()
  }
})
}

try {
  boot()
} catch (err) {
  runtimeStatus.markError(err)
}
