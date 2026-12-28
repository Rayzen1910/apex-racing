import { Scene, Color, Fog, PerspectiveCamera, HemisphereLight, DirectionalLight } from 'three'
import { startLoop } from './core/Loop.js'
import { createRenderer } from './rendering/createRenderer.js'
import { createChaseCamera } from './rendering/ChaseCamera.js'
import { createWorld, FIXED_STEP } from './physics/createWorld.js'
import { createStepper } from './physics/createStepper.js'
import { createComposer } from './effects/createComposer.js'
import { createInput, createKeyboardSource, createTouchSource } from './controls/createInput.js'
import { createGamepadSource } from './controls/createGamepad.js'
import { loadControlSettings, saveControlSettings, resetControlSettings } from './controls/settings.js'
import { createFormulaCar } from './vehicles/FormulaCar.js'
import { createCarView } from './vehicles/FormulaCarView.js'
import { createCircuitData } from './tracks/circuitData.js'
import { createCircuitPhysics } from './tracks/circuitPhysics.js'
import { createCircuitView } from './tracks/circuitView.js'
import { createRaceSession, createOffTrackChecker, RACE_PHASES } from './race/raceSession.js'
import { createTelemetry } from './race/telemetry.js'
import { createHud } from './ui/Hud.js'
import { createRaceOverlays } from './ui/RaceOverlays.js'
import { createSettingsPanel } from './ui/SettingsPanel.js'
import { createTouchMode } from './controls/touchMode.js'
import { createTouchControls } from './ui/TouchControls.js'

const renderer = createRenderer()
renderer.info.autoReset = false
const scene = new Scene()
scene.background = new Color(0x8fb8d8)
scene.fog = new Fog(0x8fb8d8, 150, 700)
const camera = new PerspectiveCamera(60, innerWidth / innerHeight, 0.2, 900)
const sun = new DirectionalLight(0xffffff, 1.6)
sun.position.set(30, 60, -20)
scene.add(new HemisphereLight(0xffffff, 0x445566, 1.6), sun)

const world = createWorld()
const circuit = createCircuitData()
const circuitPhysics = createCircuitPhysics(world, circuit)
const circuitView = createCircuitView(circuit)
scene.add(circuitView.group)
const isOffTrack = createOffTrackChecker(circuit)
const raceSession = createRaceSession(circuit.checkpoints, { isOffTrack })
const car = createFormulaCar(world)
const START = [circuit.start.x, circuit.start.z]
car.reset(...START)
raceSession.seed(car.body.position.x, car.body.position.z)
const view = createCarView(scene, car.cfg)
const chase = createChaseCamera(camera)
const composer = createComposer(renderer, scene, camera)
let controlSettings = loadControlSettings()
const getSettings = () => controlSettings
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
const settingsPanel = createSettingsPanel(document.getElementById('settings'), {
  getSettings,
  onChange(next) {
    controlSettings = saveControlSettings(next)
  },
  onReset() {
    controlSettings = resetControlSettings()
    return controlSettings
  },
})
let touchControls = null, debugWanted = true
// never leave a pedal or the stick stuck when focus, pause, finish, or layout changes
const release = () => { controls.clear(); touchControls?.release() }

const resetCarToStart = () => {
  car.reset(...START)
  prev.copy(car.body.position); prevQ.copy(car.body.quaternion)
  chase.snap()
}
const doRestart = () => {
  release()
  resetCarToStart()
  raceSession.restart(car.body.position.x, car.body.position.z)
}
const doPauseToggle = () => {
  if (raceSession.togglePause()) release()
}
const overlays = createRaceOverlays(document.getElementById('overlays'), {
  onPauseToggle: doPauseToggle,
  onResume() {
    raceSession.resume()
  },
  onRestart: doRestart,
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
  },
  onHide() {
    document.body.classList.remove('touch')
    hud.debug.hidden = !debugWanted
    touchControls.destroy()
    touchControls = null
  },
})
document.body.classList.toggle('mobile', touchMode.mobile)
for (const type of ['blur', 'pagehide', 'orientationchange']) addEventListener(type, release)
document.addEventListener('visibilitychange', () => document.hidden && release())
addEventListener('keydown', (e) => {
  if (e.repeat || e.ctrlKey || e.metaKey) return
  if (e.code === 'Escape' || e.code === 'KeyP') {
    e.preventDefault()
    doPauseToggle()
  }
})

let input = controls.read()
const GATED_INPUT = { throttle: 0, brake: 1, steer: 0, handbrake: false, reset: false, source: '' }
let activeInput = GATED_INPUT
let prevPhase = raceSession.state.phase
const prev = car.body.position.clone(), prevQ = car.body.quaternion.clone()
const pos = prev.clone(), quat = prevQ.clone()
const stepper = createStepper(FIXED_STEP, (dt) => {
  prev.copy(car.body.position); prevQ.copy(car.body.quaternion)
  car.update(activeInput, dt)
  world.step(dt)
  if (raceSession.state.phase === RACE_PHASES.RUNNING) {
    telemetry.step(car.state, dt)
  }
  raceSession.step(car.body.position.x, car.body.position.z, dt)
})

addEventListener('resize', () => {
  camera.aspect = innerWidth / innerHeight
  camera.updateProjectionMatrix()
  renderer.setSize(innerWidth, innerHeight)
  composer.setSize(innerWidth, innerHeight)
})

let frameMs = 16.7, debugAge = 1
startLoop(renderer, (dt) => {
  input = controls.read()
  const phase = raceSession.state.phase
  if (phase === RACE_PHASES.RUNNING && input.reset) {
    resetCarToStart()
    raceSession.resetCurrentLap(car.body.position.x, car.body.position.z)
  }
  if (phase !== RACE_PHASES.PAUSED) {
    activeInput = phase === RACE_PHASES.RUNNING ? input : GATED_INPUT
    const alpha = stepper(dt)
    if (prevPhase !== RACE_PHASES.FINISHED && raceSession.state.phase === RACE_PHASES.FINISHED) {
      release()
    }
    prev.lerp(car.body.position, alpha, pos)
    prevQ.slerp(car.body.quaternion, alpha, quat)
    view.sync(pos, quat, car.vehicle)
    chase.update(view.chassis, car.state.kmh, dt)
  }
  prevPhase = raceSession.state.phase

  frameMs += (dt * 1000 - frameMs) * 0.05
  hud.update(car.state, controls.last, raceSession.state)
  overlays.update(raceSession.state)
  settingsPanel.updateActiveDevice(controls.last, gamepad.connected)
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
  composer.render(dt)
})
