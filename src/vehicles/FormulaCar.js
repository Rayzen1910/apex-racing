// Physics only (no three.js), so it runs headless in tests.
import { Body, Box, Vec3, RaycastVehicle } from 'cannon-es'
import { CAR } from './config.js'

const clamp = (v, a, b) => Math.min(b, Math.max(a, v))
const approach = (v, t, d) => v + clamp(t - v, -d, d)

export function createFormulaCar(world, cfg = CAR) {
  const body = new Body({ mass: cfg.mass, angularDamping: 0.15, linearDamping: 0, allowSleep: false })
  body.addShape(new Box(new Vec3(...cfg.half)), new Vec3(0, 0.05, 0))
  // axle boxes so the exposed wheels hit barriers
  for (const z of [cfg.axleZ, -cfg.axleZ]) body.addShape(new Box(new Vec3(0.97, 0.08, 0.25)), new Vec3(0, 0.08, z))

  const vehicle = new RaycastVehicle({ chassisBody: body, indexRightAxis: 0, indexUpAxis: 1, indexForwardAxis: 2 })
  // order: FL, FR, RL, RR (car faces +Z, so its left is +X)
  for (const [x, z] of [[1, 1], [-1, 1], [1, -1], [-1, -1]]) {
    vehicle.addWheel({
      chassisConnectionPointLocal: new Vec3(x * cfg.trackX, cfg.connectionY, z * cfg.axleZ),
      directionLocal: new Vec3(0, -1, 0), axleLocal: new Vec3(-1, 0, 0),
      radius: cfg.wheelRadius, suspensionRestLength: cfg.restLength, maxSuspensionTravel: cfg.travel,
      suspensionStiffness: cfg.stiffness, dampingCompression: cfg.compression, dampingRelaxation: cfg.relaxation,
      maxSuspensionForce: 1e5, frictionSlip: z > 0 ? cfg.gripFront : cfg.gripRear, rollInfluence: cfg.rollInfluence,
    })
  }
  vehicle.addToWorld(world)

  const state = { speed: 0, kmh: 0, gear: 1, rpm: cfg.idleRpm, throttle: 0, brake: 0, steer: 0, steerAngle: 0, shift: 0 }
  const fwd = new Vec3(), f = new Vec3(), at = new Vec3(), axis = new Vec3(0, 0, 1)
  const ramp = (v, t, up, down, dt) => approach(v, t, (Math.abs(t) > Math.abs(v) && t * v >= 0 ? up : down) * dt)

  function update(input, dt) {
    body.quaternion.vmult(axis, fwd)
    const v = body.velocity.length()
    state.speed = body.velocity.dot(fwd)
    state.kmh = v * 3.6
    state.throttle = ramp(state.throttle, input.brake > 0.05 ? 0 : clamp(input.throttle, 0, 1), cfg.throttleUp, cfg.throttleDown, dt)
    state.brake = ramp(state.brake, clamp(input.brake, 0, 1), cfg.brakeUp, cfg.brakeDown, dt)
    // Progressive steering: slower to wind on at speed, quick to centre
    const attack = cfg.steerAttack + (cfg.steerAttackFast - cfg.steerAttack) * Math.min(v / 60, 1)
    state.steer = ramp(state.steer, clamp(input.steer, -1, 1), attack, cfg.steerReturn, dt) // +1 = right

    // Steering lock shrinks with speed, following the grip available
    const latAccel = cfg.steerLatG * (9.82 + cfg.downforce * v * v / cfg.mass)
    const lock = Math.min(cfg.maxSteer, latAccel * 2 * cfg.axleZ / Math.max(v * v, 1))
    state.steerAngle = -state.steer * lock
    vehicle.setSteeringValue(state.steerAngle, 0)
    vehicle.setSteeringValue(state.steerAngle, 1)

    // Simulated 8-speed automatic: drives RPM, HUD and a short torque cut
    const top = cfg.gearTopKmh, speedKmh = Math.max(0, state.speed * 3.6)
    state.shift = Math.max(0, state.shift - dt)
    if (!state.shift) {
      if (state.gear < top.length && speedKmh > top[state.gear - 1] * 0.96) { state.gear++; state.shift = cfg.shiftTime }
      else if (state.gear > 1 && speedKmh < top[state.gear - 2] * 0.82) { state.gear--; state.shift = cfg.shiftTime }
    }
    state.rpm = clamp(cfg.maxRpm * speedKmh / top[state.gear - 1], cfg.idleRpm, cfg.maxRpm)

    const drive = state.shift ? 0 : state.throttle * Math.min(cfg.maxDrive, cfg.power / Math.max(v, 1))
    // Brake force follows available load (weight + downforce). cannon brakes are impulses per step.
    const load = cfg.mass * 9.82 + cfg.downforce * v * v
    const brake = state.brake * Math.min(cfg.maxBrake, cfg.brakeMu * load) * dt
    const hand = input.handbrake && state.kmh < cfg.handbrakeMaxKmh ? cfg.handbrake * dt / 2 : 0
    const coast = state.throttle < 0.05 ? 4 : 0
    for (let i = 0; i < 4; i++) {
      const front = i < 2
      vehicle.applyEngineForce(front ? 0 : -drive / 2 * (hand ? 0 : 1), i)
      vehicle.setBrake(brake * (front ? cfg.brakeBiasFront : 1 - cfg.brakeBiasFront) / 2 + (front ? 0 : coast + hand), i)
    }

    // Aero: drag + rolling resistance against velocity, downforce split front/rear
    if (v > 0.1) {
      body.velocity.scale(-(cfg.drag * v + cfg.rolling / v), f)
      body.applyForce(f)
    }
    const down = cfg.downforce * v * v
    for (let end = 0; end < 2; end++) {
      const z = end ? -cfg.axleZ : cfg.axleZ, share = end ? 1 - cfg.aeroFront : cfg.aeroFront
      at.set(0, -down * share, 0)
      body.quaternion.vmult(at, f)
      at.set(0, 0, z)
      body.quaternion.vmult(at, at)
      body.applyForce(f, at)
    }
  }

  function reset(x = 0, z = 0, heading = 0) {
    body.position.set(x, 0.42, z)
    body.quaternion.setFromEuler(0, heading, 0)
    for (const k of ['velocity', 'angularVelocity', 'force', 'torque']) body[k].setZero()
    body.previousPosition.copy(body.position)
    body.interpolatedPosition.copy(body.position)
    body.interpolatedQuaternion.copy(body.quaternion)
    body.aabbNeedsUpdate = true
    Object.assign(state, { speed: 0, kmh: 0, gear: 1, rpm: cfg.idleRpm, throttle: 0, brake: 0, steer: 0, steerAngle: 0, shift: 0 })
    for (const w of vehicle.wheelInfos) Object.assign(w, { rotation: 0, deltaRotation: 0, engineForce: 0, brake: 0, steering: 0 })
  }
  reset()
  return { body, vehicle, state, update, reset, cfg }
}
