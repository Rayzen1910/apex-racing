import test from 'node:test'
import assert from 'node:assert/strict'
import { createWorld, FIXED_STEP } from '../src/physics/createWorld.js'
import { createPadPhysics } from '../src/tracks/testPad.js'
import { createFormulaCar } from '../src/vehicles/FormulaCar.js'
import { CAR } from '../src/vehicles/config.js'
import {
  GARAGE_STORAGE_KEY,
  BODY_TYPES,
  CAR_CATALOG,
  LIVERY_STYLES,
  DEFAULT_CAR_ID,
  getCarSpec,
  validateGarageLoadout,
  createDefaultGarageLoadout,
  loadGarageLoadout,
  saveGarageLoadout,
  resetGarageLoadout,
  applyGarageConfig,
  computeCarDisplayStats,
  resolveErsRegenMultiplier,
} from '../src/vehicles/carCatalog.js'
import { RECORDS_STORAGE_KEY, DIFFICULTY_STORAGE_KEY } from '../src/race/gameModes.js'
import { TYRE_STORAGE_KEY } from '../src/race/tyreModel.js'
import { CHAMPIONSHIP_STORAGE_KEY } from '../src/race/championship.js'

function createMemoryStorage() {
  const map = new Map()
  return {
    getItem: (k) => (map.has(k) ? map.get(k) : null),
    setItem: (k, v) => { map.set(k, String(v)) },
    removeItem: (k) => { map.delete(k) },
  }
}

test('all 5 garage vehicles exist, are fictional, unlocked, and free', () => {
  assert.equal(CAR_CATALOG.length, 5)
  const expectedIds = ['formula', 'gt_sport', 'prototype', 'muscle_coupe', 'hyper_ev']
  assert.deepEqual(CAR_CATALOG.map((c) => c.id), expectedIds)
  assert.deepEqual(CAR_CATALOG.map((c) => c.bodyType), Object.values(BODY_TYPES))
  assert.equal(LIVERY_STYLES.length, 4)

  const banned = ['FERRARI', 'MERCEDES', 'RED BULL', 'MCLAREN', 'PORSCHE', 'LAMBORGHINI', 'TESLA', 'MUSTANG', 'FORMULA 1', 'F1']
  for (const car of CAR_CATALOG) {
    assert.equal(car.unlocked, true, `${car.id} must be unlocked`)
    assert.equal(car.free, true, `${car.id} must be free`)
    const text = `${car.name} ${car.classLabel} ${car.tagline}`.toUpperCase()
    for (const word of banned) {
      assert.equal(text.includes(word), false, `${car.id} text must not include "${word}"`)
    }
  }
})

test('loadout validation clamps tuning ranges, falls back invalid values, and persists isolated key', () => {
  const invalid = validateGarageLoadout({
    carId: 'non_existent',
    primary: 'not-a-hex',
    accent: '#GGGGGG',
    rim: 123,
    livery: 'invalid_style',
    number: 999,
    tyre: 'ultra_soft',
    wingBias: 4.5,
    brakePower: 0.2,
    suspension: 2.8,
  })
  assert.equal(invalid.carId, DEFAULT_CAR_ID)
  assert.equal(invalid.primary, '#d7263d')
  assert.equal(invalid.accent, '#f2f2f2')
  assert.equal(invalid.rim, '#334155')
  assert.equal(invalid.livery, 'stripes')
  assert.equal(invalid.number, 99)
  assert.equal(invalid.tyre, 'medium')
  assert.equal(invalid.wingBias, 1.0)
  assert.equal(invalid.brakePower, 0.85)
  assert.equal(invalid.suspension, 1.15)

  assert.equal(validateGarageLoadout({ number: -5 }).number, 1)
  assert.equal(validateGarageLoadout({ wingBias: -99 }).wingBias, -1.0)

  const storage = createMemoryStorage()
  storage.setItem(RECORDS_STORAGE_KEY, '{"sentinel":1}')
  storage.setItem(DIFFICULTY_STORAGE_KEY, 'hard')
  storage.setItem(TYRE_STORAGE_KEY, 'soft')
  storage.setItem(CHAMPIONSHIP_STORAGE_KEY, '{"rounds":2}')

  const custom = saveGarageLoadout({
    carId: 'hyper_ev',
    primary: '#06B6D4',
    accent: '#F3F5F8',
    rim: '#D4AF37',
    livery: 'carbon',
    number: 42,
    tyre: 'hard',
    wingBias: -0.5,
    brakePower: 1.1,
    suspension: 0.95,
  }, storage)

  const raw = storage.getItem(GARAGE_STORAGE_KEY)
  assert.ok(raw && raw.includes('hyper_ev'))
  assert.deepEqual(loadGarageLoadout(storage), custom)
  assert.equal(custom.primary, '#06b6d4')

  // Unrelated storage keys remain completely untouched.
  assert.equal(storage.getItem(RECORDS_STORAGE_KEY), '{"sentinel":1}')
  assert.equal(storage.getItem(DIFFICULTY_STORAGE_KEY), 'hard')
  assert.equal(storage.getItem(TYRE_STORAGE_KEY), 'soft')
  assert.equal(storage.getItem(CHAMPIONSHIP_STORAGE_KEY), '{"rounds":2}')

  // Corrupt JSON safely falls back to defaults.
  storage.setItem(GARAGE_STORAGE_KEY, '{bad-json')
  assert.deepEqual(loadGarageLoadout(storage), createDefaultGarageLoadout())

  const reset = resetGarageLoadout(storage, 'gt_sport')
  assert.equal(reset.carId, 'gt_sport')
  assert.equal(loadGarageLoadout(storage).carId, 'gt_sport')
})

test('applyGarageConfig never mutates CAR and preserves 120 Hz stability for all 5 classes', () => {
  const baseSnapshot = JSON.stringify(CAR)
  const protoCfg = applyGarageConfig(CAR, { carId: 'prototype', wingBias: 1.0 })
  const muscleCfg = applyGarageConfig(CAR, { carId: 'muscle_coupe', wingBias: -1.0 })
  const evCfg = applyGarageConfig(CAR, { carId: 'hyper_ev' })

  assert.equal(JSON.stringify(CAR), baseSnapshot, 'CAR config must never be mutated')
  assert.ok(protoCfg.downforce > CAR.downforce)
  assert.ok(muscleCfg.maxDrive > CAR.maxDrive)
  assert.ok(muscleCfg.gripRear < CAR.gripRear)
  assert.ok(resolveErsRegenMultiplier({ carId: 'hyper_ev' }) > resolveErsRegenMultiplier({ carId: 'formula' }))
  assert.ok(evCfg.drag < CAR.drag)

  const lowWingStats = computeCarDisplayStats({ carId: 'formula', wingBias: -1 })
  const highWingStats = computeCarDisplayStats({ carId: 'formula', wingBias: 1 })
  assert.ok(lowWingStats.speed > highWingStats.speed)
  assert.ok(highWingStats.grip > lowWingStats.grip)

  // Every vehicle class drives stably at 120 Hz without NaN or rollover.
  for (const spec of CAR_CATALOG) {
    const world = createWorld()
    createPadPhysics(world)
    const cfg = applyGarageConfig(CAR, createDefaultGarageLoadout(spec.id))
    const car = createFormulaCar(world, cfg)
    car.reset(0, -440)
    for (let i = 0; i < 360; i++) {
      car.update({ throttle: 1, brake: 0, steer: i > 180 ? 0.35 : 0, handbrake: 0, reset: false, source: 'keyboard' }, FIXED_STEP)
      world.step(FIXED_STEP)
    }
    const q = car.body.quaternion
    const up = 1 - 2 * (q.x ** 2 + q.z ** 2)
    assert.ok(Number.isFinite(car.body.position.x), `${spec.id} x finite`)
    assert.ok(up > 0.92, `${spec.id} stays upright (up=${up.toFixed(3)})`)
    assert.ok(car.state.kmh > 80, `${spec.id} accelerates cleanly (kmh=${car.state.kmh.toFixed(1)})`)
  }
})
